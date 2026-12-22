import Fastify, { type FastifyInstance, type FastifyServerOptions } from "fastify";
import { addMetrics } from "./metrics.ts";

export interface AppState {
  shuttingDown: boolean;
}

export interface AppOptions {
  logger?: FastifyServerOptions["logger"];
  state?: AppState;
}

export function buildApp(options: AppOptions = {}): FastifyInstance {
  const state = options.state ?? { shuttingDown: false };
  const app = Fastify({
    logger: options.logger ?? false,
    // Requests that still arrive on open connections while closing are served, not rejected.
    return503OnClosing: false,
  });

  addMetrics(app);

  // logLevel "warn" keeps successful probes out of the logs.
  app.get("/healthz", { logLevel: "warn" }, async () => ({ status: "ok" }));

  app.get("/readyz", { logLevel: "warn" }, async (_request, reply) => {
    if (state.shuttingDown) {
      return reply.code(503).send({ status: "shutting down" });
    }
    return { status: "ready" };
  });

  // Example route: replace it with your own.
  app.get<{ Params: { name: string } }>("/hello/:name", async (request) => ({
    message: `Hello, ${request.params.name}!`,
  }));

  return app;
}
