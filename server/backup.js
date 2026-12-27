// A safe copy of everything, while the server runs: one file for each day of the week.  node server/backup.js
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const data = process.env.DATA || join(dirname(fileURLToPath(import.meta.url)), 'data'), dir = join(data, 'backup'), to = join(dir, `harbour-${new Date().getUTCDay()}.db`), part = to + '.part';
mkdirSync(dir, { recursive: true }); rmSync(part, { force: true });
const d = new DatabaseSync(join(data, 'harbour.db'), { readOnly: true }); d.exec('PRAGMA busy_timeout = 5000'); d.prepare('VACUUM INTO ?').run(part); d.close();
const c = new DatabaseSync(part, { readOnly: true }), ok = c.prepare('PRAGMA integrity_check').get().integrity_check; c.close(); if (ok !== 'ok') throw new Error(ok);
renameSync(part, to); console.log(to, statSync(to).size);
