// Dependency-free load test with the same shape as k6.js: node loadtest/run.mjs [base] [timeScale] [userScale]
// Each virtual user loops: home page, then bootstrap (signed out, or signed in for 1 in 5), then sleeps 1 s.
// Aborts if 5xx > 5% for 2 minutes or p99 > 5x the baseline.
const BASE = process.argv[2] || 'http://localhost:8899';
const SCALE = Number(process.argv[3] || 1); // 1 = 1m/3m/1m like k6.js; 0.25 = quarter length
const USERS = Number(process.argv[4] || 1); // 3 = 3x the users (stress test)
const stages = [[60, 20], [180, 50], [60, 0]].map(([s, t]) => [s * SCALE * 1000, t * USERS]);
const lat = []; let ok = 0, fail = 0, s5 = 0, n = 0; const win = [];
const pct = (a, p) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
async function hit(path, cookie) {
  const t = performance.now();
  try {
    const r = await fetch(BASE + path, { headers: cookie ? { cookie } : {} }); await r.arrayBuffer();
    const ms = performance.now() - t; lat.push(ms); win.push([Date.now(), r.status >= 500]); n++;
    if (r.ok) ok++; else { fail++; if (r.status >= 500) s5++; }
    return r;
  } catch { fail++; s5++; n++; win.push([Date.now(), true]); }
}
async function login() {
  const r = await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: BASE }, body: JSON.stringify({ email: 'maryam@waab.ae', password: 'waab-demo-2026' }) });
  return (r.headers.get('set-cookie') || '').split(';')[0];
}
const t0 = Date.now(); const total = stages.reduce((a, [d]) => a + d, 0);
const target = () => { let e = Date.now() - t0, prev = 0; for (const [d, t] of stages) { if (e <= d) return prev + (t - prev) * (e / d); e -= d; prev = t; } return -1; };
let stop = false, baseline = 0, aborted = '';
const cookie = await login();
async function vu(i) { while (!stop) { if (i >= target()) { await new Promise((r) => setTimeout(r, 200)); continue; } await hit('/'); await hit('/api/bootstrap', i % 5 === 0 ? cookie : undefined); await new Promise((r) => setTimeout(r, 1000)); } }
const users = Array.from({ length: 50 * USERS }, (_, i) => vu(i));
const monitor = setInterval(() => {
  const now = Date.now(); while (win.length && win[0][0] < now - 120000) win.shift();
  const recent = lat.slice(-500);
  if (!baseline && now - t0 > 15000) baseline = pct(lat, 0.99);
  const e5 = win.filter((w) => w[1]).length / Math.max(1, win.length);
  if (now - t0 > 120000 && e5 > 0.05) aborted = `5xx rate ${(e5 * 100).toFixed(1)}% over 2 min`;
  if (baseline && pct(recent, 0.99) > 5 * baseline && recent.length >= 200) aborted = `p99 ${pct(recent, 0.99).toFixed(0)} ms > 5x baseline ${baseline.toFixed(0)} ms`;
  process.stdout.write(`t=${((now - t0) / 1000).toFixed(0)}s users=${Math.max(0, Math.round(target()))} req=${n} p95=${pct(recent, 0.95).toFixed(0)}ms\n`);
  if (aborted || now - t0 > total) { stop = true; clearInterval(monitor); }
}, 15000);
await Promise.all(users);
const secs = (Date.now() - t0) / 1000;
console.log(JSON.stringify({ aborted: aborted || false, seconds: Math.round(secs), requests: n, rps: +(n / secs).toFixed(1), p50: +pct(lat, 0.5).toFixed(1), p95: +pct(lat, 0.95).toFixed(1), p99: +pct(lat, 0.99).toFixed(1), max: +Math.max(...lat).toFixed(1), errorRate: +(fail / Math.max(1, n)).toFixed(4), http5xx: s5, baselineP99: +baseline.toFixed(1) }, null, 1));
const passed = !aborted && pct(lat, 0.95) < 500 && fail / n < 0.01;
console.log(passed ? 'PASS: p95 < 500 ms and errors < 1%' : 'FAIL'); process.exit(passed ? 0 : 1);
