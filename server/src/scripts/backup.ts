import { loadConfig, loadDotEnv } from '../config';
import { openDb } from '../db';
import { backupNow } from '../backup';

// Usage: npm run backup
loadDotEnv();
const cfg = loadConfig();
const db = openDb(cfg.DB_PATH);
const r = backupNow(db, cfg.BACKUP_DIR, cfg.BACKUP_KEEP);
db.close();
console.log(`Backup written: ${r.file} (${r.bytes} bytes)`);
