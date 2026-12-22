import { Counter, collectDefaultMetrics, Histogram, Registry } from "@prometheus-io/client";
import type { FastifyInstance } from "fastify";

// Probes and scrapes are not user traffic: they are frequent, fast and almost
// always successful, so counting them would hide real errors from the SLO.
const UNCOUNTED_ROUTES = new Set(["/healthz", "/readyz", "/metrics"]);

export function addMetrics(app: FastifyInstance): void {
  const registry = new Registry();
  collectDefaultMetrics({ register: registry });

  const labelNames = ["method", "route", "status"] as const;
  const requests = new Counter({
    name: "http_requests_total",
    help: "Total HTTP requests.",
    labelNames,
    registers: [registry],
  });
  const duration = new Histogram({
    name: "http_request_duration_seconds",
    help: "HTTP request duration in seconds.",
    labelNames,
    // 0.3 is the latency SLO threshold: it must stay a bucket boundary.
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.2, 0.3, 0.5, 1, 2.5, 5, 10],
    registers: [registry],
  });

  app.addHook("onResponse", async (request, reply) => {
    // The route pattern (/hello/:name), never the URL: each URL would be a new series.
    const route = request.routeOptions.url ?? "unmatched";
    if (UNCOUNTED_ROUTES.has(route)) return;
    const labels = { method: request.method, route, status: reply.statusCode };
    requests.inc(labels);
    duration.observe(labels, reply.elapsedTime / 1000);
  });

  app.get("/metrics", { logLevel: "warn" }, async (_request, reply) => {
    reply.type(registry.contentType);
    return registry.metrics();
  });
}
