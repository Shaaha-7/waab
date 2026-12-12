import type { Logger } from './logger';

/*
 * In-process background job queue with retries, exponential backoff + jitter
 * and per-attempt timeouts. Keeps slow work (emails, webhooks, exports) off
 * the request path. For multiple server instances, swap for BullMQ + Redis
 * behind the same enqueue() interface.
 */

type Handler = (payload: any, signal: AbortSignal) => Promise<void>;
interface Job { id: number; name: string; payload: unknown; attempt: number }

export function createJobs(log: Logger, opts: { maxAttempts?: number; baseDelayMs?: number; timeoutMs?: number } = {}) {
  const { maxAttempts = 5, baseDelayMs = 500, timeoutMs = 10_000 } = opts;
  const handlers = new Map<string, Handler>();
  const timers = new Set<NodeJS.Timeout>();
  let seq = 0;
  let pending = 0;
  const stats = { done: 0, failed: 0, retried: 0 };

  const schedule = (job: Job, delay: number) => {
    pending++;
    const t = setTimeout(async () => {
      timers.delete(t);
      try {
        const handler = handlers.get(job.name);
        if (!handler) throw new Error(`no handler for ${job.name}`);
        await handler(job.payload, AbortSignal.timeout(timeoutMs));
        stats.done++;
        log.debug({ job: job.name, id: job.id, attempt: job.attempt }, 'job done');
      } catch (err) {
        if (job.attempt + 1 < maxAttempts) {
          stats.retried++;
          const backoff = baseDelayMs * 2 ** job.attempt + Math.random() * baseDelayMs;
          log.warn({ job: job.name, id: job.id, attempt: job.attempt, err: String(err) }, 'job failed, retrying');
          schedule({ ...job, attempt: job.attempt + 1 }, backoff);
        } else {
          stats.failed++;
          log.error({ job: job.name, id: job.id, err: String(err) }, 'job failed permanently (dead letter)');
        }
      } finally { pending--; }
    }, delay);
    t.unref?.();
    timers.add(t);
  };

  return {
    register(name: string, fn: Handler) { handlers.set(name, fn); },
    enqueue(name: string, payload: unknown) { schedule({ id: ++seq, name, payload, attempt: 0 }, 0); },
    stats: () => ({ ...stats, pending }),
    stop() { timers.forEach(clearTimeout); timers.clear(); },
  };
}
export type Jobs = ReturnType<typeof createJobs>;

/** POST JSON with a timeout; non-2xx counts as failure so the queue retries. */
export async function postJson(url: string, body: unknown, signal: AbortSignal) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
  if (!r.ok) throw new Error(`webhook responded ${r.status}`);
}
