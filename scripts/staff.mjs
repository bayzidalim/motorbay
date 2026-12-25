import nextEnv from '@next/env';
import { randomBytes, scryptSync } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Secret, TOTP } from 'otpauth';

nextEnv.loadEnvConfig(process.cwd());
const [emailInput, role] = process.argv.slice(2);
const email = emailInput?.trim().toLowerCase();
const password = process.env.MOTORBAY_STAFF_PASSWORD;
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !['owner', 'catalog', 'operations', 'finance'].includes(role) ||
    !password || password.length < 14 || password.length > 128) {
  console.error('Usage: supply MOTORBAY_STAFF_PASSWORD (14–128 characters) and run npm run staff -- email role');
  process.exit(1);
}
const path = resolve(process.env.MOTORBAY_DB_PATH || '.motorbay/store.sqlite');
mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
const db = new DatabaseSync(path);
db.exec(`
  PRAGMA busy_timeout = 5000;
  CREATE TABLE IF NOT EXISTS staff (email TEXT PRIMARY KEY, hash TEXT NOT NULL, salt TEXT NOT NULL, otp TEXT NOT NULL, role TEXT NOT NULL, last_step INTEGER NOT NULL DEFAULT -1);
  CREATE TABLE IF NOT EXISTS staff_sessions (token TEXT PRIMARY KEY, email TEXT NOT NULL REFERENCES staff(email) ON DELETE CASCADE, expires INTEGER NOT NULL);
`);
const salt = randomBytes(16).toString('hex');
const otp = new TOTP({ issuer: 'Motorbay', label: email, secret: new Secret({ size: 20 }) });
db.exec('BEGIN IMMEDIATE');
try {
  db.prepare(`INSERT INTO staff VALUES (?, ?, ?, ?, ?, -1)
    ON CONFLICT(email) DO UPDATE SET hash=excluded.hash, salt=excluded.salt, otp=excluded.otp, role=excluded.role, last_step=-1`
  ).run(email, scryptSync(password, salt, 64).toString('hex'), salt, otp.secret.base32, role);
  db.prepare('DELETE FROM staff_sessions WHERE email = ?').run(email);
  db.exec('COMMIT');
} catch (error) {
  db.exec('ROLLBACK');
  throw error;
}
console.log('Enter this setup key in your authenticator app using a time-based, six-digit account:');
console.log(otp.secret.base32);
db.close();
