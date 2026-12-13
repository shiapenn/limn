import http from 'k6/http';
import { check, sleep } from 'k6';

/**
 * Manual / nightly k6 load test for Ask hardening (WP-19.1f V135).
 * Acceptance: at a 20x burst, /api/health p95 < 200ms, excess Ask requests get 429 + Retry-After, zero 5xx.
 */
export const options = {
  scenarios: {
    ask_burst: {
      executor: 'constant-vus',
      vus: 20,
      duration: '30s',
      exec: 'askBurst',
    },
    health_probe: {
      executor: 'constant-arrival-rate',
      rate: 5,
      timeUnit: '1s',
      duration: '30s',
      preAllocatedVUs: 5,
      exec: 'healthProbe',
    },
  },
  thresholds: {
    'http_req_duration{endpoint:health}': ['p(95)<200'],
    'http_req_failed{status:5xx}': ['rate==0'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:4000';

export function askBurst() {
  const res = http.post(
    `${BASE_URL}/api/ask`,
    JSON.stringify({ query: 'What advisory lock architecture was used?' }),
    { headers: { 'Content-Type': 'application/json' }, tags: { endpoint: 'ask' } }
  );
  check(res, {
    'ask never returns 5xx': (r) => r.status < 500,
    'ask 429 includes Retry-After': (r) => r.status !== 429 || Boolean(r.headers['Retry-After']),
  });
  sleep(0.2);
}

export function healthProbe() {
  const res = http.get(`${BASE_URL}/api/health`, { tags: { endpoint: 'health' } });
  check(res, {
    'health is 200': (r) => r.status === 200,
    'health p95 budget': (r) => r.timings.duration < 200,
  });
}
