import assert from "node:assert/strict";
import { test } from "node:test";
import { buildApp } from "../src/app.ts";

async function metricsAfter(urls: string[]): Promise<string> {
  const app = buildApp();
  for (const url of urls) await app.inject(url);
  const { body } = await app.inject("/metrics");
  await app.close();
  return body;
}

test("probes answer 200", async () => {
  const app = buildApp();
  assert.equal((await app.inject("/healthz")).statusCode, 200);
  assert.equal((await app.inject("/readyz")).statusCode, 200);
  await app.close();
});

test("example route uses the parameter", async () => {
  const app = buildApp();
  const response = await app.inject("/hello/ada");
  assert.deepEqual(response.json(), { message: "Hello, ada!" });
  await app.close();
});

test("metrics label the route pattern, not the URL", async () => {
  const body = await metricsAfter(["/hello/ada", "/hello/grace"]);
  assert.match(body, /http_requests_total\{method="GET",route="\/hello\/:name",status="200"\} 2/);
  assert.match(
    body,
    /http_request_duration_seconds_bucket\{le="0.3",method="GET",route="\/hello\/:name",status="200"\} 2/,
  );
  assert.doesNotMatch(body, /ada|grace/);
});

test("unmatched requests share one route value", async () => {
  const body = await metricsAfter(["/nope/1", "/nope/2"]);
  assert.match(body, /http_requests_total\{method="GET",route="unmatched",status="404"\} 2/);
  assert.doesNotMatch(body, /\/nope/);
});

test("probes and scrapes are not counted", async () => {
  const body = await metricsAfter(["/healthz", "/readyz", "/metrics"]);
  assert.doesNotMatch(body, /route="\/(healthz|readyz|metrics)"/);
});

test("logs requests as JSON but not successful probes", async () => {
  const lines: string[] = [];
  const app = buildApp({ logger: { level: "info", stream: { write: (l) => lines.push(l) } } });
  for (const url of ["/healthz", "/readyz", "/metrics"]) await app.inject(url);
  assert.equal(lines.length, 0);
  await app.inject("/hello/ada");
  assert.ok(lines.length > 0);
  for (const line of lines) JSON.parse(line);
  await app.close();
});
