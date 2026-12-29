import { connect } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";

/** The daemon writes its token a moment before it listens, so a suite that has the token still waits here. */
export async function waitForPort(port) {
  for (let i = 0; i < 100; i++) {
    const open = await new Promise((done) => {
      const socket = connect({ host: "127.0.0.1", port: Number(port) });
      socket.once("connect", () => { socket.destroy(); done(true); });
      socket.once("error", () => done(false));
    });
    if (open) return;
    await sleep(50);
  }
  throw new Error(`nothing listens on port ${port}`);
}
