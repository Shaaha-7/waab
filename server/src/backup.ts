import { mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { Logger } from './logger';

/* Online, consistent backups with VACUUM INTO (safe while the app runs).
   Restore: stop the server, run `npm run restore -- <file>`, start it. */

export function backupNow(db: DatabaseSync, dir: string, keep: number) {
  mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = resolve(join(dir, `waab-${stamp}.db`));
  // path is built by us from a timestamp; still escape quotes defensively
  db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
  const files = readdirSync(dir).filter((f) => /^waab-.*\.db$/.test(f)).sort();
  for (const old of files.slice(0, Math.max(0, files.length - keep))) rmSync(join(dir, old));
  return { file, bytes: statSync(file).size };
}

export function scheduleBackups(db: DatabaseSync, dir: string, keep: number, hours: number, log: Logger) {
  if (!hours) return () => {};
  const run = () => {
    try { const r = backupNow(db, dir, keep); log.info({ backup: r.file, bytes: r.bytes }, 'backup written'); }
    catch (err) { log.error({ err }, 'backup failed'); }
  };
  const t = setInterval(run, hours * 3600_000);
  t.unref();
  return () => clearInterval(t);
}
