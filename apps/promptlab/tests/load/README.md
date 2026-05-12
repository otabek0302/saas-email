# PromptLab Load Tests (k6)

This directory contains the [k6](https://k6.io) load-test scripts referenced
by TASK-151. They enforce the SoW Phase 10.7 NFRs on staging before a
production launch and are run nightly against staging.

## Install k6

```bash
# macOS
brew install k6

# Ubuntu / Debian
sudo gpg -k
sudo gpg --no-default-keyring --keyring /usr/share/keyrings/k6-archive-keyring.gpg --keyserver hkp://keyserver.ubuntu.com:80 --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D69
echo "deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] https://dl.k6.io/deb stable main" | sudo tee /etc/apt/sources.list.d/k6.list
sudo apt-get update && sudo apt-get install k6

# Docker
docker pull grafana/k6
```

## Environment variables

| Var               | Default                       | Notes                                                    |
| ----------------- | ----------------------------- | -------------------------------------------------------- |
| `K6_BASE_URL`     | `http://localhost:4000`       | Target API base URL                                      |
| `K6_AUTH_TOKEN`   | _empty_                       | Required for `search.js`, `ai-parse.js`, `export.js`     |
| `K6_WORKERS`      | `8`                           | Used by `ai-parse.js` to scale RPS to BullMQ concurrency |
| `K6_OUT_INFLUX`   | _empty_                       | Set to push results to InfluxDB / Grafana Cloud          |

## Scripts

| Script         | Profile                                     | Thresholds                                      |
| -------------- | ------------------------------------------- | ----------------------------------------------- |
| `signup.js`    | 100 RPS sustained for 5 min                 | p95 < 1000ms, errors < 1%                       |
| `search.js`    | 200 RPS sustained for 3 min                 | p95 < 500ms (TR-NFR-03), errors < 1%            |
| `ai-parse.js`  | 100 req/min × `$K6_WORKERS` for 10 min      | p95 < 5000ms, p99 < 8000ms, 0 quota_exceeded    |
| `export.js`    | Ramping arrival rate up to 10 RPS for 5 min | create p95 < 1500ms, ready p95 < 30s            |

## Running locally

```bash
# Bring the stack up in another terminal
pnpm --filter @promptlab/api dev
pnpm --filter @promptlab/web dev

# Run a single script
k6 run tests/load/k6/signup.js

# Stream results to JSON for further analysis
k6 run --out json=results-signup.json tests/load/k6/signup.js
```

## Running against staging

```bash
export K6_BASE_URL=https://api.staging.trypromptlab.com
export K6_AUTH_TOKEN="$(./infra/scripts/mint-staging-token.sh)"

k6 run tests/load/k6/signup.js
k6 run tests/load/k6/search.js
k6 run tests/load/k6/ai-parse.js
k6 run tests/load/k6/export.js
```

> All four scripts must pass their declared thresholds before a release
> candidate may be promoted to production. CI enforces this nightly
> (`.github/workflows/security.yml` + a separate `load.yml` cadence).

## Seeding data

The `search.js` and `export.js` scripts assume the target workspace has at
least 10k extracted records. Use the API testing endpoint to seed:

```bash
curl -X POST "$K6_BASE_URL/api/_e2e/seed-bulk" \
  -H "x-e2e-token: $E2E_TEST_TOKEN" \
  -H "content-type: application/json" \
  -d '{"workspaceId": "<id>", "count": 10000}'
```

## Result interpretation

k6 prints a summary on exit. Failing thresholds are also non-zero exit
codes — CI treats them as build failures. Investigate by:

1. Re-running with `--http-debug=full` for the offending endpoint.
2. Cross-referencing Sentry + Pino logs by timestamp.
3. Inspecting Postgres slow-query log (queries > 250ms).
4. Checking BullMQ queue depth (`ai-parse`, `sync`, `export`) — see
   `infra/scripts/health-check.sh`.
