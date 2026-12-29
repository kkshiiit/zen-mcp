// Build the Windows release: one zip that needs only Node. Run through `npm run package:windows`.
import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "build");
const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const name = `zen-mcp-windows-${version}`;
const stage = join(out, name);
rmSync(stage, { recursive: true, force: true });
mkdirSync(stage, { recursive: true });

// Same relative layout as the repository: the server finds the daemon at ../../daemon/dist.
const packages = new Set();
for (const part of ["server", "daemon"]) {
  const { metafile } = await build({
    entryPoints: [join(root, part, "dist", "index.js")],
    outfile: join(stage, "app", part, "dist", "index.js"),
    absWorkingDir: root,
    bundle: true, platform: "node", format: "esm", target: "node22", metafile: true, logLevel: "warning",
    // Bundled CommonJS dependencies still call require() for Node's own modules.
    banner: { js: 'import { createRequire as __createRequire } from "node:module"; const require = __createRequire(import.meta.url);' },
  });
  for (const input of Object.keys(metafile.inputs)) {
    const match = /^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(input);
    if (match) packages.add(match[1]);
  }
}
// The extension bundles these (see extension/src/*/inject.ts).
for (const p of ["@babel/standalone", "eval5", "@mozilla/readability", "turndown", "tldts", "tldts-core"]) packages.add(`node_modules/${p}`);
writeFileSync(join(stage, "app", "package.json"), '{ "type": "module" }\n');

const notices = [...packages].sort().map((dir) => {
  const pkg = JSON.parse(readFileSync(join(root, dir, "package.json"), "utf8"));
  const files = readdirSync(join(root, dir)).filter((f) => /^(licen[cs]e|notice)/i.test(f));
  const text = files.map((f) => readFileSync(join(root, dir, f), "utf8").trim()).join("\n\n");
  return `${"=".repeat(78)}\n${pkg.name} ${pkg.version} (${pkg.license})\n\n${text || "(no license file in the package)"}`;
});
writeFileSync(join(stage, "THIRD-PARTY-LICENSES.txt"), notices.join("\n\n") + "\n");

// Node 22's native recursive copy garbles non-ASCII Windows paths; a filter selects the JS one.
cpSync(join(root, "extension", "dist"), join(stage, "extension"), { recursive: true, filter: () => true });
cpSync(join(root, "extension", "scripts", "sign.mjs"), join(stage, "sign.mjs"));
for (const f of ["setup.mjs", "install.cmd", "uninstall.cmd", "sign-extension.cmd", "copy-token.cmd"]) cpSync(join(root, "windows", f), join(stage, f));
for (const f of ["README.md", "README.es.md", "LICENSE-MIT", "LICENSE-APACHE"]) cpSync(join(root, f), join(stage, f));

const zip = join(out, `${name}.zip`);
rmSync(zip, { force: true });
// Windows' own tar writes zips; the one Git for Windows puts on PATH does not.
const tar = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe");
const run = spawnSync(tar, ["-a", "-c", "-f", zip, "-C", out, name], { stdio: "inherit" });
if (run.status !== 0 || !existsSync(zip)) throw new Error("could not write the zip");
const sha = createHash("sha256").update(readFileSync(zip)).digest("hex");
writeFileSync(`${zip}.sha256`, `${sha}  ${name}.zip\n`);
console.log(`${zip}\nsha256 ${sha}`);
