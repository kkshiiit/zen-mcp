// Install and uninstall against a throwaway user profile. Needs `npm run package:windows` output;
// builds it when missing. Never touches the real profile, the real daemon or port 8766.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { withRule, withoutRule } from "../windows/setup.mjs";

const PORT = "18891";
const skip = process.platform !== "win32";
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const release = resolve("build", `zen-mcp-windows-${version}`);
let home, env;

// Stands in for the claude CLI: same command line, same file.
const FAKE_CLAUDE = `
const fs = require("fs"), path = require("path");
const file = path.join(process.env.CLAUDE_CONFIG_DIR, ".claude.json");
const data = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
const [, action, name, ...rest] = process.argv.slice(2);
data.mcpServers ??= {};
if (action === "remove") delete data.mcpServers[name];
else {
  const cut = rest.indexOf("--");
  const [command, ...args] = rest.slice(cut + 1);
  data.mcpServers[name] = { command, args, env: Object.fromEntries(rest.slice(0, cut).flatMap((a, i) => a === "-e" ? [rest[i + 1].split("=")] : [])) };
}
fs.writeFileSync(file, JSON.stringify(data));
`;

before(() => {
  if (skip) return;
  rmSync(release, { recursive: true, force: true });
  assert.equal(spawnSync(process.execPath, ["windows/package.mjs"]).status, 0, "package");
  home = mkdtempSync(join(tmpdir(), "zen setup ñ-")); // a space and an accent, like real profiles
  mkdirSync(join(home, "bin"));
  writeFileSync(join(home, "bin", "fake-claude.cjs"), FAKE_CLAUDE);
  writeFileSync(join(home, "bin", "claude.cmd"), `@"${process.execPath}" "%~dp0fake-claude.cjs" %*\r\n`);
  mkdirSync(join(home, ".claude"));
  env = {
    ...process.env, USERPROFILE: home, APPDATA: join(home, "AppData", "Roaming"), CLAUDE_CONFIG_DIR: join(home, ".claude"),
    PATH: `${join(home, "bin")};${process.env.PATH ?? process.env.Path}`,
  };
  delete env.XDG_CONFIG_HOME;
  delete env.Path;
});

after(() => {
  if (home) rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

const setup = (script, ...args) => {
  const run = spawnSync(process.execPath, [script, ...args], { env, encoding: "utf8", timeout: 60_000 });
  return { status: run.status, out: run.stdout + run.stderr };
};
const entries = () => JSON.parse(readFileSync(join(home, ".claude", ".claude.json"), "utf8")).mcpServers;
const listening = () => spawnSync("netstat", ["-ano", "-p", "TCP"], { encoding: "utf8" }).stdout.split("\n").some((l) => l.includes(`127.0.0.1:${PORT} `) && l.includes("LISTENING"));
const lnk = () => join(env.APPDATA, "Microsoft", "Windows", "Start Menu", "Programs", "Startup", "zen-mcp.lnk");

test("the CLAUDE.md rule is added once and removed without a trace", () => {
  for (const original of ["", "# Mine\n", "# Mine", "# Mío\r\n\r\n- ñ\r\n", "\uFEFF# Bom\n\n\n"]) {
    const added = withRule(original, "line 1\nline 2");
    assert.ok(added.startsWith(original));
    assert.equal(withRule(added, "line 1\nline 2"), added);
    assert.equal(withoutRule(added), original);
    if (original.includes("\r\n")) assert.doesNotMatch(added, /[^\r]\n/);
  }
  assert.equal(withoutRule("nothing here"), "nothing here");
  const edited = `${withRule("before\n", "r")}after\n`;
  assert.match(withoutRule(edited), /^before\n+after\n$/);
});

test("defaults: registers, starts the daemon, touches nothing optional", { skip }, () => {
  writeFileSync(join(home, ".claude", ".claude.json"), JSON.stringify({ keep: 1, mcpServers: { other: { command: "x" } } }));
  const run = setup(join(release, "setup.mjs"), "install", "--port", PORT, "--no-input");
  assert.equal(run.status, 0, run.out);
  const entry = entries()["zen-ext"];
  assert.equal(entry.args[0], join(home, ".zen-mcp", "app", "server", "dist", "index.js"));
  assert.deepEqual(entry.args.slice(1), ["--port", PORT, "--start-daemon"]);
  assert.deepEqual(entry.env, { ZEN_MCP_NAV_MEMORY: "0" });
  assert.deepEqual(entries().other, { command: "x" });
  assert.ok(existsSync(join(home, ".config", "zen-mcp", "auth.token")));
  assert.ok(listening());
  assert.ok(!existsSync(lnk()));
  assert.ok(!existsSync(join(home, ".claude", "CLAUDE.md")));
});

test("the bundled server answers over MCP", { skip }, () => {
  const { command, args } = entries()["zen-ext"];
  const init = { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "t", version: "0" } } };
  const run = spawnSync(command, args, { env, input: JSON.stringify(init) + "\n", encoding: "utf8", timeout: 20_000 });
  assert.match(run.stdout, /"name":"zen-ext-mcp"/, run.stderr);
});

test("reinstall with every option, from the installed copy too", { skip }, () => {
  writeFileSync(join(home, ".claude", "CLAUDE.md"), "# Mis reglas\n");
  mkdirSync(join(home, ".zen-mcp", "signed"));
  writeFileSync(join(home, ".zen-mcp", "signed", "x.xpi"), "signed");
  const all = ["--port", PORT, "--no-input", "--advanced", "--nav-memory", "--autostart", "--default-browser"];
  assert.equal(setup(join(release, "setup.mjs"), "install", ...all).status, 0);
  const run = setup(join(home, ".ZEN-MCP", "setup.mjs"), "install", ...all); // Windows ignores case
  assert.equal(run.status, 0, run.out);
  assert.deepEqual(entries()["zen-ext"].env, { ZEN_MCP_ENABLE: "evaluate,cookies,storage,script" });
  assert.ok(existsSync(lnk()));
  assert.ok(existsSync(join(home, ".zen-mcp", "signed", "x.xpi")), "an update keeps the signed extension");
  const rules = readFileSync(join(home, ".claude", "CLAUDE.md"), "utf8");
  assert.ok(rules.startsWith("# Mis reglas\n"));
  assert.equal(rules.split("zen-mcp:start").length, 2);
});

test("uninstall removes what was installed and nothing else", { skip }, () => {
  const run = setup(join(home, ".zen-mcp", "setup.mjs"), "uninstall", "--no-input");
  assert.equal(run.status, 0, run.out);
  assert.deepEqual(entries(), { other: { command: "x" } });
  assert.equal(readFileSync(join(home, ".claude", "CLAUDE.md"), "utf8"), "# Mis reglas\n");
  assert.ok(!existsSync(lnk()));
  assert.ok(!existsSync(join(home, ".zen-mcp")));
  assert.ok(!listening());
  assert.ok(existsSync(join(home, ".config", "zen-mcp", "auth.token")), "kept without --purge");
});

test("someone else's zen-ext entry and folder are left alone", { skip }, () => {
  const mine = { command: "node", args: ["C:\\other\\server.js"] };
  writeFileSync(join(home, ".claude", ".claude.json"), JSON.stringify({ mcpServers: { "zen-ext": mine } }));
  assert.equal(setup(join(release, "setup.mjs"), "install", "--port", PORT, "--no-input").status, 0);
  assert.deepEqual(entries()["zen-ext"], mine);
  assert.equal(setup(join(home, ".zen-mcp", "setup.mjs"), "uninstall", "--no-input", "--purge").status, 0);
  assert.deepEqual(entries()["zen-ext"], mine);
  assert.ok(!existsSync(join(home, ".config", "zen-mcp")));
  mkdirSync(join(home, ".zen-mcp"));
  writeFileSync(join(home, ".zen-mcp", "notes.txt"), "mine");
  assert.equal(setup(join(release, "setup.mjs"), "install", "--port", PORT, "--no-input").status, 1);
  assert.equal(readFileSync(join(home, ".zen-mcp", "notes.txt"), "utf8"), "mine");
});
