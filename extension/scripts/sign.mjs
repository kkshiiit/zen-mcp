#!/usr/bin/env node
// Sign the extension with YOUR addons.mozilla.org account, on any OS.
//
// Mozilla ties an add-on id to the account that first signed it, so each person needs an id of
// their own. It is generated once and kept in ~/.config/zen-mcp/extension-id (or passed with
// --id): reusing it is what lets a new version update the installed one.
//
// Credentials come from the environment, ~/.config/zen-mcp/.env, or a prompt, and reach web-ext
// by environment variable, never as arguments other processes can list. They are never saved.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { fileURLToPath, pathToFileURL } from "node:url";

const WEB_EXT = "web-ext@10.10.0";
const configDir = join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "zen-mcp");
const ID_RE = /^[\w.-]*@[\w.-]+$/;

export function extensionId(explicit, file = join(configDir, "extension-id")) {
  const saved = existsSync(file) ? readFileSync(file, "utf8").trim() : "";
  const id = explicit || saved || `zen-ext-mcp@local-${randomBytes(4).toString("hex")}`;
  if (!ID_RE.test(id)) throw new Error(`invalid extension id "${id}" (expected something@something)`);
  if (id !== saved) {
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    writeFileSync(file, id + "\n");
  }
  return id;
}

/** Copy the built extension with this person's id, so the repository's manifest never changes. */
export function stage(source, target, id) {
  // Node 22's native recursive copy garbles non-ASCII Windows paths; a filter selects the JS one.
  cpSync(source, target, { recursive: true, filter: () => true });
  const file = join(target, "manifest.json");
  const manifest = JSON.parse(readFileSync(file, "utf8"));
  manifest.browser_specific_settings.gecko.id = id;
  writeFileSync(file, JSON.stringify(manifest, null, 2));
  return manifest.version;
}

function envFileCredentials() {
  const out = {};
  const file = process.env.ZEN_EXT_ENV_FILE ?? join(configDir, ".env");
  if (!existsSync(file)) return out;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?(AMO_KEY|AMO_SECRET)\s*=\s*(.*)$/.exec(line);
    if (m) out[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
  }
  return out;
}

/**
 * What is wrong with a pasted key, or "" when its shape is right. Never repeats the value.
 * shortcut: assumes Mozilla's current key format; if it changes, AMO_KEY and AMO_SECRET skip this check.
 */
export function keyProblem(kind, value) {
  if (kind === "issuer") {
    return /^user:\d+:\d+$/.test(value) ? "" : "Eso no es el issuer: tiene la forma user:123:456 / Not the issuer: it looks like user:123:456";
  }
  if (/^[0-9a-f]{64}$/i.test(value)) return "";
  if (value.startsWith("user:")) return "Pegaste el issuer otra vez; copiá el secret / That is the issuer again; copy the secret";
  return `Llegaron ${value.length} caracteres; el secret tiene 64, solo 0-9 y a-f. Pegalo una sola vez / Got ${value.length} characters; the secret has 64, only 0-9 and a-f. Paste it once`;
}

async function credentials() {
  const file = envFileCredentials();
  let key = process.env.AMO_KEY || file.AMO_KEY;
  let secret = process.env.AMO_SECRET || file.AMO_SECRET;
  if ((!key || !secret) && process.stdin.isTTY) {
    console.log("Claves gratuitas / free keys: https://addons.mozilla.org/developers/addon/api/key/");
    let hidden = false;
    const output = new Writable({
      write(chunk, _enc, done) {
        if (!hidden) process.stdout.write(chunk);
        done();
      },
    });
    const rl = createInterface({ input: process.stdin, output, terminal: true });
    const ask = async (kind, prompt) => {
      for (;;) {
        if (kind === "secret") process.stdout.write(prompt); // readline's own echo is muted
        hidden = kind === "secret";
        const value = (await rl.question(prompt)).trim();
        if (hidden) console.log();
        hidden = false;
        const problem = keyProblem(kind, value);
        if (!problem) return value;
        console.log(problem);
      }
    };
    key = await ask("issuer", "JWT issuer (user:...): ");
    secret = await ask("secret", "JWT secret (no se ve / hidden): ");
    rl.close();
  }
  if (!key || !secret) throw new Error("AMO_KEY and AMO_SECRET are not set (environment or ~/.config/zen-mcp/.env)");
  return { key, secret };
}

async function main() {
  const here = dirname(fileURLToPath(import.meta.url));
  const arg = (name) => {
    const i = process.argv.indexOf(name);
    return i > 0 ? process.argv[i + 1] : undefined;
  };
  const source = resolve(arg("--source") ?? join(here, "..", "dist"));
  const outDir = resolve(arg("--out") ?? join(here, "..", "web-ext-artifacts"));
  if (!existsSync(join(source, "manifest.json"))) throw new Error(`no built extension in ${source}: run npm run build first`);

  const id = extensionId(arg("--id"));
  const work = mkdtempSync(join(tmpdir(), "zen-mcp-sign-"));
  try {
    const version = stage(source, join(work, "dist"), id);
    const { key, secret } = await credentials();
    console.log(`Firmando / signing ${id} ${version}...`);
    process.env.NoDefaultCurrentDirectoryInExePath = "1"; // no npx from the current folder
    // Constant arguments only: npx is a .cmd on Windows, so this goes through a shell.
    const run = spawnSync(`npx --yes ${WEB_EXT} sign --source-dir=dist --artifacts-dir=out --channel=unlisted`, {
      cwd: work,
      shell: true,
      stdio: "inherit",
      env: { ...process.env, WEB_EXT_API_KEY: key, WEB_EXT_API_SECRET: secret, AMO_KEY: "", AMO_SECRET: "" },
    });
    const xpi = run.status === 0 && readdirSync(join(work, "out")).find((f) => f.endsWith(".xpi"));
    if (!xpi) throw new Error("web-ext did not produce a signed .xpi; its message is above");
    mkdirSync(outDir, { recursive: true });
    cpSync(join(work, "out", xpi), join(outDir, xpi));
    console.log(join(outDir, xpi));
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((err) => {
    console.error(`error: ${err.message}`);
    process.exit(1);
  });
}
