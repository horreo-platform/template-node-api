# Node API service

A TypeScript HTTP service on the Horreo platform. CI/CD and deployment come from
[horreo-platform/platform](https://github.com/horreo-platform/platform).

## Run locally

You need the Node.js version in `engines.node` of `package.json`. There is no
build step: Node runs the TypeScript files directly.

```sh
npm ci
npm start
curl http://localhost:8080/hello/world
```

If port 8080 is taken (a local Horreo cluster uses it), set `PORT`.

## Test

```sh
npm run lint     # Biome and type check
npm test
npm run format   # Fix formatting and safe lint findings
```

The test that sends `SIGTERM` to a real process is skipped on Windows. It runs on Linux.

## Layout

| File              | Content                                              |
| ----------------- | ---------------------------------------------------- |
| `src/app.ts`      | Routes. Add yours here; `/hello/:name` is an example |
| `src/metrics.ts`  | Prometheus metrics                                   |
| `src/shutdown.ts` | Graceful shutdown                                    |
| `src/server.ts`   | Configuration and startup                            |

Node only strips types: `enum`, parameter properties and other syntax that
generates code do not work. Relative imports need the `.ts` extension.

## What the platform expects

Keep these true, or deployment and monitoring will break:

- Listens on `0.0.0.0:8080`.
- `GET /healthz` answers while the process is alive.
- `GET /readyz` answers 200 when it can take traffic, and 503 once shutdown starts.
- `GET /metrics` exposes `http_requests_total` and `http_request_duration_seconds`
  with the labels `method`, `route` and `status`. `route` is the route pattern, or
  `unmatched`. Probes and `/metrics` are not counted. Keep the `0.3` bucket: it is
  the latency SLO threshold.
- Logs are JSON on stdout. `LOG_LEVEL` sets the level (default `info`).
- On `SIGTERM` it turns unready, waits 5 s (`SHUTDOWN_DELAY_MS`), finishes
  in-flight requests and exits 0, or exits 1 after 20 s.
- Runs without root, on a read-only filesystem: do not write to disk, not even `/tmp`.

## How a change reaches dev

1. Open a pull request. CI tests, builds and scans the image.
2. Merge it. CI publishes the image and writes its digest to `values-dev.yaml`
   in the `deploy` branch.
3. Argo CD applies it.

## How it reaches prod

1. Run **Actions → Promote**. It opens a pull request with the version running in dev.
2. Review and merge it.
3. Argo CD deploys the same image digest to prod. Nothing is rebuilt.

## Roll back

Revert the deployment commit in the `deploy` branch (through a pull request if the
branch requires one). Argo CD restores the previous version. Reverting code on
`main` instead builds a new image and only reaches dev until you promote it.
