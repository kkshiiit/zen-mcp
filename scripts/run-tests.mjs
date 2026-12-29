// Every offline suite, one at a time: they bind fixed ports.
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";

const files = readdirSync("scripts").filter((f) => f.endsWith(".test.mjs")).map((f) => `scripts/${f}`);
const failed = [];
for (const file of files) {
  const run = spawnSync(process.execPath, ["--test", file], { encoding: "utf8", timeout: 180_000 });
  const count = (what) => /\d+/.exec(new RegExp(`^\\S+ ${what} \\d+`, "m").exec(run.stdout ?? "")?.[0] ?? "")?.[0] ?? "?";
  console.log(`${run.status === 0 ? "ok  " : "FAIL"} ${file}  pass ${count("pass")}  fail ${count("fail")}  skipped ${count("skipped")}`);
  if (run.status !== 0) {
    failed.push(file);
    console.log(run.stdout, run.stderr);
  }
}
const smoke = spawnSync(process.execPath, ["scripts/smoke.mjs"], { encoding: "utf8", timeout: 60_000 });
console.log(`${smoke.status === 0 ? "ok  " : "FAIL"} scripts/smoke.mjs`);
if (smoke.status !== 0) {
  failed.push("scripts/smoke.mjs");
  console.log(smoke.stdout, smoke.stderr);
}
console.log(failed.length ? `\n${failed.length} failed: ${failed.join(", ")}` : "\nall suites passed");
process.exit(failed.length ? 1 : 0);
