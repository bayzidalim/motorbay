import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { cookies } from 'next/headers';
import { TOTP } from 'otpauth';
import { database, transaction, audit, storageAvailable } from './database';

const derive = promisify(scrypt);
const cookieName = 'motorbay_staff';
const lifetime = 8 * 60 * 60;
const digest = (token: string) => createHash('sha256').update(token).digest('hex');
export const roles = ['catalog', 'operations', 'finance', 'owner'] as const;
export type Role = typeof roles[number];
export type Staff = { email: string; role: Role };
type Credentials = Staff & { hash: string; salt: string; otp: string; last_step: number };

export async function currentStaff() {
  if (!storageAvailable()) return undefined;
  const token = (await cookies()).get(cookieName)?.value;
  if (!token) return undefined;
  return database().prepare(`
    SELECT staff.email, staff.role FROM staff_sessions JOIN staff USING (email)
    WHERE token = ? AND expires > ?
  `).get(digest(token), Date.now()) as Staff | undefined;
}

export function allowed(staff: Staff, role: Role) {
  return staff.role === 'owner' || staff.role === role;
}

export async function signIn(email: string, password: string, code: string) {
  if (!storageAvailable() || email.length > 254 || password.length > 128 || !/^\d{6}$/.test(code)) return false;
  const record = database().prepare('SELECT * FROM staff WHERE email = ?').get(email) as Credentials | undefined;
  const now = Date.now();
  const limit = transaction(db => {
    db.prepare('DELETE FROM login_limits WHERE reset <= ?').run(now);
    const increment = db.prepare(`INSERT INTO login_limits (key, attempts, reset) VALUES (?, 1, ?)
      ON CONFLICT(key) DO UPDATE SET attempts = attempts + 1 RETURNING attempts`);
    const perAccount = increment.get(digest(email), now + 600_000);
    const global = increment.get('all', now + 600_000);
    return Number(perAccount?.attempts) <= 8 && Number(global?.attempts) <= 80;
  });
  if (!limit) return false;
  const proof = await derive(password, record?.salt ?? 'motorbay-invalid-user', 64) as Buffer;
  if (!record || !timingSafeEqual(proof, Buffer.from(record.hash, 'hex'))) return false;
  const otp = new TOTP({ secret: record.otp, period: 30, digits: 6 });
  const delta = otp.validate({ token: code, timestamp: now, window: 1 });
  if (delta === null) return false;
  const step = Math.floor(now / 30_000) + delta;
  const token = randomBytes(32).toString('base64url');
  const accepted = transaction(db => {
    const result = db.prepare('UPDATE staff SET last_step = ? WHERE email = ? AND last_step < ?').run(step, email, step);
    if (!result.changes) return false;
    db.prepare('DELETE FROM staff_sessions WHERE expires <= ?').run(now);
    db.prepare('DELETE FROM login_limits WHERE key = ?').run(digest(email));
    db.prepare('INSERT INTO staff_sessions VALUES (?, ?, ?)').run(digest(token), email, now + lifetime * 1000);
    audit(db, email, 'staff.sign_in', email, '');
    return true;
  });
  if (!accepted) return false;
  (await cookies()).set(cookieName, token, {
    httpOnly: true, secure: process.env.MOTORBAY_SECURE_COOKIE !== 'false' && process.env.NODE_ENV === 'production',
    sameSite: 'strict', path: '/admin', maxAge: lifetime,
  });
  return true;
}

export async function signOut() {
  const jar = await cookies();
  const token = jar.get(cookieName)?.value;
  if (token && storageAvailable()) database().prepare('DELETE FROM staff_sessions WHERE token = ?').run(digest(token));
  jar.set(cookieName, '', { path: '/admin', maxAge: 0 });
}
