/**
 * PromptLab AI extraction load test — 100 req/min/worker sustained.
 *
 * Why 100 req/min/worker? The SoW NFR (Phase 10.7) sets p95 < 5s per email
 * and 30s per 100-email batch. We pace at 100/min/worker to match
 * BullMQ concurrency tuning (ai-parse=8 workers per box).
 *
 * Threshold contract:
 *   - p95 latency < 5000ms per email
 *   - p99 < 8000ms
 *   - error rate < 1%
 *   - LLM cost guardrail: 0 quota_exceeded responses
 *
 * Run:
 *   K6_BASE_URL=https://staging.trypromptlab.com \
 *   K6_AUTH_TOKEN=... \
 *   K6_WORKERS=8 \
 *   k6 run ai-parse.js
 */

import http from 'k6/http';
import { check } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';
import { randomString } from 'https://jslib.k6.io/k6-utils/1.4.0/index.js';

const BASE_URL = __ENV.K6_BASE_URL || 'http://localhost:4000';
const TOKEN = __ENV.K6_AUTH_TOKEN || '';
const WORKERS = parseInt(__ENV.K6_WORKERS || '8', 10);
// 100 req/min/worker == 100 * workers RPM total. k6 wants RPS.
const TOTAL_RPM = 100 * WORKERS;
const TOTAL_RPS = Math.max(1, Math.round(TOTAL_RPM / 60));

export const options = {
  scenarios: {
    ai_parse: {
      executor: 'constant-arrival-rate',
      rate: TOTAL_RPS,
      timeUnit: '1s',
      duration: '10m',
      preAllocatedVUs: Math.max(20, TOTAL_RPS * 2),
      maxVUs: Math.max(50, TOTAL_RPS * 4),
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<5000', 'p(99)<8000'],
    http_req_failed: ['rate<0.01'],
    'ai_parse_success_rate': ['rate>0.99'],
    'llm_quota_exceeded': ['count==0'],
  },
};

const successRate = new Rate('ai_parse_success_rate');
const latency = new Trend('ai_parse_latency_ms');
const quotaExceeded = new Counter('llm_quota_exceeded');

const SAMPLE_EMAIL = `From: sales@example-supplier.com
Subject: Quote 5000 units SKU-AX-22 FOB Shanghai

Hello,

Please find our offer below:
  - Product: SKU-AX-22 stainless valves
  - Qty: 5000 units
  - Unit price: USD 4.80
  - Incoterm: FOB Shanghai
  - Lead time: 4 weeks
  - Payment: 30% TT advance, 70% on BL

Best regards`;

export default function () {
  const body = JSON.stringify({
    rawEmailId: `load-${randomString(10)}`,
    subject: `Quote ${randomString(6)}`,
    body: SAMPLE_EMAIL,
    from: `sales+${randomString(4)}@example-supplier.com`,
  });
  const res = http.post(`${BASE_URL}/api/extraction-ai/parse`, body, {
    headers: {
      'content-type': 'application/json',
      authorization: TOKEN ? `Bearer ${TOKEN}` : '',
      'x-load-test': 'k6-ai-parse',
    },
    timeout: '30s',
  });
  latency.add(res.timings.duration);
  if (res.status === 429 || /quota/i.test(res.body || '')) {
    quotaExceeded.add(1);
  }
  const ok = check(res, {
    'status 200/202': (r) => r.status === 200 || r.status === 202,
    'has run id': (r) => {
      try {
        const j = r.json();
        return !!(j && (j.runId || j.extractionRunId));
      } catch (_e) {
        return false;
      }
    },
  });
  successRate.add(ok);
}
