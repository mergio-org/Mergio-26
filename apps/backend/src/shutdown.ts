import type { Server } from "node:http";

const DEFAULT_SHUTDOWN_TIMEOUT_MS = 10_000;

export function closeServer(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

type ShutdownOptions = {
  timeoutMs?: number;
  exit?: (code: number) => void;
  logError?: (message: string, error?: unknown) => void;
};

/**
 * Returns a signal handler that runs `cleanup` at most once, forces exit after `timeoutMs`
 * if cleanup hangs, and exits 0 on success or 1 on timeout/error.
 */
export function createShutdownHandler(
  cleanup: () => Promise<void>,
  options: ShutdownOptions = {},
) {
  const timeoutMs = options.timeoutMs ?? DEFAULT_SHUTDOWN_TIMEOUT_MS;
  const exit = options.exit ?? ((code: number) => process.exit(code));
  const logError = options.logError ?? ((message, error) => console.error(message, error));
  let shuttingDown = false;

  return async function shutdown() {
    if (shuttingDown) return;
    shuttingDown = true;

    const forceExitTimer = setTimeout(() => {
      logError(`Graceful shutdown timed out after ${timeoutMs}ms; forcing exit.`);
      exit(1);
    }, timeoutMs);
    forceExitTimer.unref();

    try {
      await cleanup();
      clearTimeout(forceExitTimer);
      exit(0);
    } catch (error) {
      clearTimeout(forceExitTimer);
      logError("Graceful shutdown failed.", error);
      exit(1);
    }
  };
}
