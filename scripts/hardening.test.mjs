// What a web page or another local program can reach on the daemon port, what is off until the
// user turns it on, and --start-daemon. No browser.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocket } from "ws";
import { extensionId, keyProblem, stage } from "../extension/scripts/sign.mjs";
import { resolveSecret } from "../server/dist/secrets.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 18881;
const LAUNCH_PORT = 18882;
let dir, daemon, token, tokenPath;

const daemonArgs = (port) => [join(root, "daemon/dist/index.js"), "--port", String(port), "--token-file", tokenPath, "--nav-db", join(dir, "nav")];

before(async () => {
  dir = await mkdtemp(join(tmpdir(), "zen-hardening-"));
  tokenPath = join(dir, "auth.token");
  daemon = spawn(process.execPath, daemonArgs(PORT), { stdio: ["ignore", "ignore", "pipe"] });
  await new Promise((ok) => daemon.stderr.on("data", (d) => String(d).includes("daemon listening") && ok()));
  token = (await readFile(tokenPath, "utf8")).trim();
});

after(async () => {
  daemon?.kill();
  await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

function hello(origin, payload) {
  return new Promise((done) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}`, origin ? { origin } : {});
    ws.on("open", () => ws.send(payload ?? JSON.stringify({ type: "hello", protocolVersion: 1, role: "client", token })));
    ws.on("message", (d) => {
      done(JSON.parse(String(d)).type);
      ws.close();
    });
    ws.on("close", (code) => done(`closed ${code}`));
    ws.on("error", (e) => done(e.message));
  });
}

test("only the extension and non-browser clients may open the socket, even with the token", async () => {
  assert.equal(await hello(), "welcome");
  assert.equal(await hello("moz-extension://6d1f0f5e-0000-4000-8000-000000000000"), "welcome");
  for (const origin of ["https://example.com", "http://127.0.0.1:8766", "http://localhost", "null", "file://", "https://moz-extension.example.com"]) {
    assert.match(await hello(origin), /401/, origin);
  }
});

test("an unauthenticated peer cannot send a large first message", async () => {
  assert.equal(await hello(undefined, "x".repeat(5000)), "closed 1009");
});

function mcp(args, env) {
  const child = spawn(process.execPath, [join(root, "server/dist/index.js"), "--token-file", tokenPath, ...args], {
    stdio: ["pipe", "pipe", "pipe"], env: { ...process.env, ZEN_MCP_NAV_MEMORY: "0", ...env },
  });
  let buf = "", id = 0;
  const waiting = new Map();
  child.stdout.on("data", (d) => {
    buf += d;
    const lines = buf.split("\n");
    buf = lines.pop();
    for (const line of lines.filter(Boolean)) {
      const msg = JSON.parse(line);
      waiting.get(msg.id)?.(msg.result);
    }
  });
  const send = (method, params = {}) => new Promise((ok) => {
    waiting.set(++id, ok);
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });
  const init = send("initialize", { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "t", version: "0" } });
  return { child, send, init };
}

const OPT_IN = ["get_cookies", "set_cookies", "clear_cookies", "get_storage", "set_storage", "clear_storage", "evaluate_script", "run_script"];

test("cookie, storage, evaluate and script tools are off until ZEN_MCP_ENABLE names them", async () => {
  const off = mcp(["--port", String(PORT)], { ZEN_MCP_ENABLE: "" });
  try {
    assert.match((await off.init).instructions, /evaluate_script .* turned off/);
    const names = (await off.send("tools/list")).tools.map((x) => x.name);
    assert.deepEqual(OPT_IN.filter((n) => names.includes(n)), []);
    const batch = await off.send("tools/call", { name: "batch", arguments: { steps: [{ tool: "get_cookies", args: {} }] } });
    assert.match(batch.content[0].text, /get_cookies is turned off/);
    const nested = await off.send("tools/call", { name: "batch", arguments: { steps: [{ tool: "run_script", args: { code: "return 1" } }] } });
    assert.match(nested.content[0].text, /run_script is turned off/);
  } finally {
    off.child.kill();
  }
  const scripts = mcp(["--port", String(PORT)], { ZEN_MCP_ENABLE: "script" });
  try {
    await scripts.init;
    const run = await scripts.send("tools/call", { name: "run_script", arguments: { code: "return await zen.eval(1, 'return 1');" } });
    assert.match(run.content[0].text, /evaluate_script is turned off/);
  } finally {
    scripts.child.kill();
  }
  const some = mcp(["--port", String(PORT)], { ZEN_MCP_ENABLE: "cookies" });
  try {
    await some.init;
    const names = (await some.send("tools/list")).tools.map((x) => x.name);
    assert.deepEqual(OPT_IN.filter((n) => names.includes(n)), OPT_IN.slice(0, 3));
  } finally {
    some.child.kill();
  }
});

test("--start-daemon launches the daemon when nothing listens, and it outlives the session", async () => {
  const session = mcp(["--port", String(LAUNCH_PORT), "--start-daemon"], {});
  let pid;
  try {
    assert.equal((await session.init).serverInfo.name, "zen-ext-mcp");
    const log = await readFile(join(dir, "daemon.log"), "utf8");
    assert.match(log, new RegExp(`"port":${LAUNCH_PORT}`));
  } finally {
    session.child.kill();
  }
  await new Promise((r) => session.child.once("close", r));
  const again = mcp(["--port", String(LAUNCH_PORT)], {});
  try {
    assert.ok((await again.init).serverInfo);
  } finally {
    again.child.kill();
    pid = portOwner(LAUNCH_PORT);
    if (pid) process.kill(pid);
  }
  assert.ok(pid, "the launched daemon owns the port");
});

function portOwner(port) {
  if (process.platform === "win32") {
    const out = spawnSync("netstat", ["-ano", "-p", "TCP"], { encoding: "utf8" }).stdout;
    return Number(new RegExp(`127\\.0\\.0\\.1:${port}\\s+\\S+\\s+LISTENING\\s+(\\d+)`).exec(out)?.[1]);
  }
  return Number(spawnSync("lsof", ["-ti", `tcp:${port}`, "-sTCP:LISTEN"], { encoding: "utf8" }).stdout.trim());
}

test("signing gives each person one stable id and leaves the build untouched", async () => {
  const file = join(dir, "extension-id");
  const id = extensionId(undefined, file);
  assert.match(id, /^zen-ext-mcp@local-[0-9a-f]{8}$/);
  assert.equal(extensionId(undefined, file), id);
  assert.throws(() => extensionId("no-at-sign", file), /invalid extension id/);
  const source = join(root, "extension/dist");
  const before = await readFile(join(source, "manifest.json"), "utf8");
  stage(source, join(dir, "staged"), id);
  assert.equal(JSON.parse(await readFile(join(dir, "staged/manifest.json"), "utf8")).browser_specific_settings.gecko.id, id);
  assert.equal(await readFile(join(source, "manifest.json"), "utf8"), before);
});

test("Windows: fill_secret reads the Credential Manager", { skip: process.platform !== "win32" }, async () => {
  const name = "ZEN_MCP_SELFTEST";
  const value = "fake-ñandú-€-9000";
  delete process.env.ZEN_MCP_SECRET_BIN;
  await assert.rejects(resolveSecret(name), /not found in the Windows Credential Manager/);
  const add = spawnSync("cmdkey", [`/generic:zen-mcp:${name}`, "/user:zen-mcp", `/pass:${value}`]);
  assert.equal(add.status, 0);
  try {
    assert.equal(await resolveSecret(name), value);
  } finally {
    spawnSync("cmdkey", [`/delete:zen-mcp:${name}`]);
  }
});

test("the signer names a badly pasted key without repeating it", () => {
  const secret = "0123456789abcdef".repeat(4);
  assert.equal(keyProblem("issuer", "user:1:2"), "");
  assert.equal(keyProblem("secret", secret), "");
  assert.match(keyProblem("issuer", secret), /user:123:456/);
  assert.match(keyProblem("secret", "user:1:2"), /issuer/);
  assert.match(keyProblem("secret", ""), /Got 0 /);
  assert.match(keyProblem("secret", secret + secret), /Got 128 /);
  for (const bad of [secret + secret, secret.slice(1)]) assert.ok(!keyProblem("secret", bad).includes(bad));
});
