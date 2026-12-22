import { setTimeout as sleep } from "node:timers/promises";
import type { FastifyInstance } from "fastify";
import type { AppState } from "./app.ts";

export interface ShutdownOptions {
  // Time to keep serving after turning unready, so Kubernetes stops sending traffic.
  drainDelayMs: number;
  // Hard limit for the whole shutdown. Kubernetes kills the pod after 30 s.
  timeoutMs: number;
}

export async function shutdown(
  app: FastifyInstance,
  state: AppState,
  { drainDelayMs, timeoutMs }: ShutdownOptions,
): Promise<void> {
  state.shuttingDown = true;
  app.log.info("shutting down");
  const timer = setTimeout(() => {
    app.log.error("shutdown timed out");
    process.exit(1);
  }, timeoutMs);
  timer.unref();

  await sleep(drainDelayMs);
  // Stops accepting connections and waits for in-flight requests.
  await app.close();
  clearTimeout(timer);
  app.log.info("shutdown complete");
}
