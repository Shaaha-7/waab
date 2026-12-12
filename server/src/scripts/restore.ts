import { copyFileSync, existsSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { loadConfig, loadDotEnv } from '../config';

// Usage (server must be stopped): npm run restore -- backups/waab-<timestamp>.db
loadDotEnv();
const cfg = loadConfig();
const file = process.argv[2];
if (!file || !existsSync(file)) { console.error('Give the path of a backup file.'); process.exit(1); }

// Refuse files that are not healthy Wa'ab databases.
const probe = new DatabaseSync(file, { readOnly: true });
const check = probe.prepare('PRAGMA integrity_check').get() as { integrity_check: string };
const hasUsers = probe.prepare("SELECT name FROM sqlite_master WHERE name = 'users'").get();
probe.close();
if (check.integrity_check !== 'ok' || !hasUsers) { console.error('Backup failed integrity check; nothing restored.'); process.exit(1); }

if (existsSync(cfg.DB_PATH)) copyFileSync(cfg.DB_PATH, `${cfg.DB_PATH}.before-restore`);
for (const ext of ['-wal', '-shm']) if (existsSync(cfg.DB_PATH + ext)) rmSync(cfg.DB_PATH + ext);
copyFileSync(file, cfg.DB_PATH);
console.log(`Restored ${file} -> ${cfg.DB_PATH} (previous copy kept as ${cfg.DB_PATH}.before-restore)`);
