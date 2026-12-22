import { type AppState, buildApp } from "./app.ts";
import { shutdown } from "./shutdown.ts";

const state: AppState = { shuttingDown: false };
const app = buildApp({ logger: { level: process.env.LOG_LEVEL || "info" }, state });

process.on("SIGTERM", () => {
  if (state.shuttingDown) return;
  const options = {
    drainDelayMs: Number(process.env.SHUTDOWN_DELAY_MS ?? 5000),
    timeoutMs: 20_000,
  };
  shutdown(app, state, options).catch((error: unknown) => {
    app.log.error(error, "shutdown failed");
    process.exit(1);
  });
});

try {
  await app.listen({ host: "0.0.0.0", port: Number(process.env.PORT ?? 8080) });
} catch (error) {
  app.log.fatal(error, "could not start");
  process.exit(1);
}
