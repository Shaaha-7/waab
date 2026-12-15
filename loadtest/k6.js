// k6 load test (https://k6.io). Run: k6 run -e BASE=https://waab-demo.onrender.com loadtest/k6.js
// Start with a baseline (~5-10% of expected peak), then ramp to 2-3x peak.
// The API allows RATE_LIMIT_MAX requests per IP per 15 min: raise it on the target
// (or test from several machines) or most API calls will return 429.
import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE = __ENV.BASE || 'http://localhost:8899';

export const options = {
  stages: [
    { duration: '1m', target: 20 }, // ramp up
    { duration: '3m', target: 50 }, // sustained load
    { duration: '1m', target: 0 },  // ramp down
  ],
  thresholds: {
    http_req_duration: ['p(95)<500'], // 95% of requests under 500 ms
    http_req_failed: ['rate<0.01'],   // under 1% errors
  },
};

export default function () {
  const home = http.get(`${BASE}/`);
  check(home, { 'home 200': (r) => r.status === 200 });
  const boot = http.get(`${BASE}/api/bootstrap`);
  check(boot, { 'bootstrap 200': (r) => r.status === 200 });
  sleep(1);
}
