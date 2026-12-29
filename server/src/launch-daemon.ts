import { spawn } from "node:child_process";
import { closeSync, openSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_LOG_BYTES = 1024 * 1024;

/**
 * Start the daemon detached and without a console window. If two sessions race, the loser
 * exits on EADDRINUSE and both connect to the winner.
 */
export function launchDaemon(opts: { host: string; port: number; tokenPath: string }): void {
  const entry = fileURLToPath(new URL("../../daemon/dist/index.js", import.meta.url));
  const logPath = join(dirname(opts.tokenPath), "daemon.log");
  const tooBig = (statSync(logPath, { throwIfNoEntry: false })?.size ?? 0) > MAX_LOG_BYTES;
  const log = openSync(logPath, tooBig ? "w" : "a", 0o600);
  try {
    const child = spawn(
      process.execPath,
      [entry, "--host", opts.host, "--port", String(opts.port), "--token-file", opts.tokenPath],
      { detached: true, stdio: ["ignore", log, log], windowsHide: true, cwd: dirname(opts.tokenPath) },
    );
    child.on("error", () => undefined); // the caller's connect retries report the failure
    child.unref();
  } finally {
    closeSync(log);
  }
}
