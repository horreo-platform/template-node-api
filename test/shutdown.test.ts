import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { test } from "node:test";
import { type AppState, buildApp } from "../src/app.ts";
import { shutdown } from "../src/shutdown.ts";

test("turns unready at once and finishes in-flight requests", async () => {
  const state: AppState = { shuttingDown: false };
  const app = buildApp({ state });
  const started = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  app.get("/slow", async () => {
    started.resolve();
    await release.promise;
    return "done";
  });
  const address = await app.listen({ host: "127.0.0.1", port: 0 });

  const inFlight = fetch(`${address}/slow`);
  await started.promise;
  const stopped = shutdown(app, state, { drainDelayMs: 200, timeoutMs: 5000 });

  // Still listening during the drain delay, but no longer ready.
  assert.equal((await fetch(`${address}/readyz`)).status, 503);
  assert.equal((await fetch(`${address}/healthz`)).status, 200);

  release.resolve();
  assert.equal(await (await inFlight).text(), "done");
  await stopped;
  await assert.rejects(fetch(`${address}/healthz`));
});

test("the server exits 0 on SIGTERM", {
  skip: process.platform === "win32" && "Windows has no SIGTERM",
  timeout: 10_000,
}, async (t) => {
  const server = spawn(process.execPath, ["src/server.ts"], {
    env: { ...process.env, PORT: "0", LOG_LEVEL: "info", SHUTDOWN_DELAY_MS: "100" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  t.after(() => server.kill("SIGKILL"));
  const exited = once(server, "exit");

  // The first log line is written once the server is listening.
  await once(createInterface({ input: server.stdout }), "line");
  server.kill("SIGTERM");

  const [code, signal] = await exited;
  assert.deepEqual({ code, signal }, { code: 0, signal: null });
});
