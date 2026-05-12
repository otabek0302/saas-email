/**
 * PromptLab export load test — creation + download.
 *
 * Two-stage flow exercised per iteration:
 *   1. POST /api/exports         → creates export job, returns export id
 *   2. Poll GET /api/exports/:id  → wait until ready
 *   3. GET signed Cloudinary URL → downloads file
 *
 * Threshold contract (TASK-151):
 *   - p95 export-create latency < 1500ms
 *   - p95 export-ready latency  < 30000ms (per SoW NFR: batch 100 emails < 30s)
 *   - error rate < 1%
 *
 * Run:
 *   K6_BASE_URL=https://staging.trypromptlab.com \
 *   K6_AUTH_TOKEN=... \
 *   k6 run export.js
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

const BASE_URL = __ENV.K6_BASE_URL || 'http://localhost:4000';
const TOKEN = __ENV.K6_AUTH_TOKEN || '';
const MAX_POLL_MS = 30_000;
const POLL_INTERVAL_MS = 500;

export const options = {
  scenarios: {
    exports: {
      executor: 'ramping-arrival-rate',
      startRate: 1,
      timeUnit: '1s',
      preAllocatedVUs: 20,
      maxVUs: 100,
      stages: [
        { target: 5, duration: '1m' },
        { target: 10, duration: '3m' },
        { target: 0, duration: '30s' },
      ],
    },
  },
  thresholds: {
    'export_create_latency_ms': ['p(95)<1500'],
    'export_ready_latency_ms': ['p(95)<30000'],
    http_req_failed: ['rate<0.01'],
    'export_success_rate': ['rate>0.99'],
  },
};

const successRate = new Rate('export_success_rate');
const createLatency = new Trend('export_create_latency_ms');
const readyLatency = new Trend('export_ready_latency_ms');

function authHeaders() {
  return {
    'content-type': 'application/json',
    authorization: TOKEN ? `Bearer ${TOKEN}` : '',
    'x-load-test': 'k6-export',
  };
}

export default function () {
  const start = Date.now();
  const createRes = http.post(
    `${BASE_URL}/api/exports`,
    JSON.stringify({
      format: 'csv',
      filter: { status: 'confirmed' },
      includeFields: ['supplier', 'total', 'currency', 'delivery_type'],
    }),
    { headers: authHeaders() },
  );
  createLatency.add(createRes.timings.duration);

  const created = check(createRes, {
    'create 201/200': (r) => r.status === 201 || r.status === 200,
  });
  if (!created) {
    successRate.add(false);
    return;
  }

  let exportId;
  try {
    exportId = createRes.json().exportId || createRes.json().id;
  } catch (_e) {
    successRate.add(false);
    return;
  }

  // Poll until ready
  let ready = false;
  let signedUrl;
  const deadline = Date.now() + MAX_POLL_MS;
  while (Date.now() < deadline) {
    const pollRes = http.get(`${BASE_URL}/api/exports/${exportId}`, {
      headers: authHeaders(),
    });
    if (pollRes.status === 200) {
      try {
        const j = pollRes.json();
        if (j.status === 'ready' && j.downloadUrl) {
          ready = true;
          signedUrl = j.downloadUrl;
          break;
        }
      } catch (_e) {
        // fall through to keep polling
      }
    }
    sleep(POLL_INTERVAL_MS / 1000);
  }
  readyLatency.add(Date.now() - start);

  if (!ready || !signedUrl) {
    successRate.add(false);
    return;
  }

  const dlRes = http.get(signedUrl, { headers: { 'x-load-test': 'k6-export-dl' } });
  const ok = check(dlRes, {
    'download 200': (r) => r.status === 200,
    'content-type csv': (r) =>
      String(r.headers['Content-Type'] || '').includes('text/csv'),
  });
  successRate.add(ok);
}
