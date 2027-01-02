import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createShutdownHandler } from "./shutdown";

describe("createShutdownHandler", () => {
  it("runs cleanup once and ignores repeated signals", async () => {
    let calls = 0;
    const exits: number[] = [];
    let release!: () => void;

    const shutdown = createShutdownHandler(
      async () => {
        calls += 1;
        await new Promise<void>((resolve) => {
          release = resolve;
        });
      },
      { timeoutMs: 1_000, exit: (code) => exits.push(code), logError: () => {} },
    );

    const first = shutdown();
    const second = shutdown();
    release();
    await Promise.all([first, second]);
    await shutdown();

    assert.equal(calls, 1);
    assert.deepEqual(exits, [0]);
  });

  it("forces exit with code 1 when cleanup hangs past the timeout", async () => {
    const exits: number[] = [];
    const logs: string[] = [];

    const shutdown = createShutdownHandler(
      () => new Promise<void>(() => {}),
      {
        timeoutMs: 25,
        exit: (code) => exits.push(code),
        logError: (message) => logs.push(message),
      },
    );

    void shutdown();
    await new Promise((resolve) => setTimeout(resolve, 60));

    assert.deepEqual(exits, [1]);
    assert.equal(logs.length, 1);
    assert.match(logs[0]!, /timed out/i);
  });

  it("exits with code 1 when cleanup throws", async () => {
    const exits: number[] = [];
    const logs: string[] = [];

    const shutdown = createShutdownHandler(
      async () => {
        throw new Error("boom");
      },
      {
        timeoutMs: 1_000,
        exit: (code) => exits.push(code),
        logError: (message) => logs.push(message),
      },
    );

    await shutdown();

    assert.deepEqual(exits, [1]);
    assert.equal(logs.length, 1);
    assert.match(logs[0]!, /failed/i);
  });
});
