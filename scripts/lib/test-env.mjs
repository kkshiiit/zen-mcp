// Shared setup for the offline suites. Import it first.
//
// 1. The suites cover the opt-in tools too, so turn them on (sensitive-tools.test.mjs covers off).
// 2. Windows cannot execute a "#!/bin/sh" or "#!/usr/bin/env node" stub. There, and only in
//    tests, execFile runs such a file through the interpreter its first line names. NODE_OPTIONS
//    carries the same patch into the servers a suite spawns. sh comes with Git for Windows.
import childProcess from "node:child_process";
import { readFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";

process.env.ZEN_MCP_ENABLE ??= "evaluate,cookies,storage,script";

if (process.platform === "win32") {
  const flag = `--import=${import.meta.url}`;
  if (!process.env.NODE_OPTIONS?.includes(flag)) {
    process.env.NODE_OPTIONS = [process.env.NODE_OPTIONS, flag].filter(Boolean).join(" ");
  }
  const original = childProcess.execFile;
  childProcess.execFile = (file, args, ...rest) => {
    let head = "";
    try {
      if (!/\.exe$/i.test(file)) head = readFileSync(file, "utf8").split("\n", 1)[0];
    } catch {
      // Not a readable path: let execFile report it.
    }
    if (!head.startsWith("#!")) return original(file, args, ...rest);
    return original(head.includes("node") ? process.execPath : "sh", [file.replaceAll("\\", "/"), ...args], ...rest);
  };
  syncBuiltinESMExports();
}
