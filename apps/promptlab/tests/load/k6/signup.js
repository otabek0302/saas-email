/**
 * PromptLab signup load test — sustain 100 RPS for 5 minutes.
 *
 * Threshold contract (TASK-151):
 *   - p95 < 1000ms (signup includes password hash + workspace bootstrap)
 *   - error rate < 1%
 *   - 100 RPS achieved across the steady plateau
 *
 * Run:
 *   K6_BASE_URL=https://staging.trypromptlab.com k6 run signup.js
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';
import { randomString } from 'https://jslib.k6.io/k6-utils/1.4.0/index.js';

const BASE_URL = __ENV.K6_BASE_URL || 'http://localhost:4000';

export const options = {
  scenarios: {
    sustained: {
      executor: 'constant-arrival-rate',
      rate: 100,
      timeUnit: '1s',
      duration: '5m',
      preAllocatedVUs: 100,
      maxVUs: 300,
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<1000'],
    http_req_failed: ['rate<0.01'],
    'signup_success_rate': ['rate>0.99'],
  },
};

const signupSuccess = new Rate('signup_success_rate');
const signupLatency = new Trend('signup_latency_ms');
const signupCount = new Counter('signup_count');

export default function () {
  const suffix = randomString(10);
  const body = JSON.stringify({
    email: `load-${suffix}@signup.test`,
    password: `Pa$$w0rd-${suffix}!`,
    workspaceName: `Load WS ${suffix}`,
    acceptTos: true,
  });
  const headers = {
    'content-type': 'application/json',
    'x-load-test': 'k6-signup',
  };

  const res = http.post(`${BASE_URL}/api/auth/signup`, body, { headers });
  signupLatency.add(res.timings.duration);
  signupCount.add(1);
  const ok = check(res, {
    'status is 201 or 200': (r) => r.status === 201 || r.status === 200,
    'body has user id': (r) => {
      try {
        const j = r.json();
        return !!(j && (j.userId || j.id));
      } catch (_e) {
        return false;
      }
    },
  });
  signupSuccess.add(ok);

  // Tiny pacing jitter to avoid lockstep at exactly 100 RPS
  sleep(Math.random() * 0.05);
}
