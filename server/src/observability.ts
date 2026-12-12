import type { RequestHandler } from 'express';
import type { Logger } from './logger';
import type { Jobs } from './jobs';

/* Minimal Prometheus-format metrics without extra dependencies.
   Scrape GET /api/metrics with `Authorization: Bearer <METRICS_TOKEN>`. */

const BUCKETS = [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5];

export function createMetrics() {
  const requests = new Map<string, number>(); // method|route|status -> count
  const latency = new Map<string, number[]>(); // route -> bucket counts (+sum, +count at the end)
  let errors5xx = 0;
  const started = Date.now();

  const middleware: RequestHandler = (req, res, next) => {
    const t0 = process.hrtime.bigint();
    res.on('finish', () => {
      const route = req.route?.path ? `${req.baseUrl}${req.route.path}` : 'unmatched';
      const key = `${req.method}|${route}|${res.statusCode}`;
      requests.set(key, (requests.get(key) ?? 0) + 1);
      const s = Number(process.hrtime.bigint() - t0) / 1e9;
      const b = latency.get(route) ?? new Array(BUCKETS.length + 2).fill(0);
      BUCKETS.forEach((le, i) => { if (s <= le) b[i]++; });
      b[BUCKETS.length] += s; b[BUCKETS.length + 1]++;
      latency.set(route, b);
    });
    next();
  };

  function render(extra: Record<string, number> = {}) {
    const out: string[] = [];
    out.push('# TYPE waab_http_requests_total counter');
    for (const [k, v] of requests) {
      const [method, route, status] = k.split('|');
      out.push(`waab_http_requests_total{method="${method}",route="${route}",status="${status}"} ${v}`);
    }
    out.push('# TYPE waab_http_request_duration_seconds histogram');
    for (const [route, b] of latency) {
      BUCKETS.forEach((le, i) => out.push(`waab_http_request_duration_seconds_bucket{route="${route}",le="${le}"} ${b[i]}`));
      out.push(`waab_http_request_duration_seconds_bucket{route="${route}",le="+Inf"} ${b[BUCKETS.length + 1]}`);
      out.push(`waab_http_request_duration_seconds_sum{route="${route}"} ${b[BUCKETS.length].toFixed(6)}`);
      out.push(`waab_http_request_duration_seconds_count{route="${route}"} ${b[BUCKETS.length + 1]}`);
    }
    const mem = process.memoryUsage();
    const gauges: Record<string, number> = {
      waab_http_5xx_total: errors5xx,
      waab_process_uptime_seconds: Math.round((Date.now() - started) / 1000),
      waab_process_rss_bytes: mem.rss,
      waab_process_heap_used_bytes: mem.heapUsed,
      ...extra,
    };
    for (const [k, v] of Object.entries(gauges)) out.push(`# TYPE ${k} gauge`, `${k} ${v}`);
    return out.join('\n') + '\n';
  }

  return { middleware, render, count5xx: () => { errors5xx++; } };
}
export type Metrics = ReturnType<typeof createMetrics>;

/** Fires a webhook alert (Slack-compatible) when 5xx errors spike, with a cooldown. */
export function createAlerter(opts: { threshold: number; windowMin: number; webhook?: string; jobs: Jobs; log: Logger }) {
  let hits: number[] = [];
  let lastAlert = 0;
  return () => {
    const now = Date.now();
    const win = opts.windowMin * 60_000;
    hits = hits.filter((t) => now - t < win);
    hits.push(now);
    if (hits.length >= opts.threshold && now - lastAlert > win) {
      lastAlert = now;
      const text = `:rotating_light: Wa'ab API: ${hits.length} server errors in the last ${opts.windowMin} min`;
      opts.log.error({ alert: true, count: hits.length }, text);
      if (opts.webhook) opts.jobs.enqueue('alert', { text });
    }
  };
}
