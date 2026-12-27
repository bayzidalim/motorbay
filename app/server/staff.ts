import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { cookies } from 'next/headers';
import { TOTP } from 'otpauth';
import { audit, database, storageAvailable, transaction } from './database';

const derive = promisify(scrypt);
const cookieName = 'motorbay_staff';
const lifetime = 8 * 60 * 60;
const digest = (token: string) => createHash('sha256').update(token).digest('hex');
export const roles = ['catalog', 'operations', 'finance', 'owner'] as const;
export type Role = typeof roles[number];
export type Staff = { email: string; role: Role };

export async function currentStaff(): Promise<Staff | undefined> {
  if (!storageAvailable()) return undefined;
  const token = (await cookies()).get(cookieName)?.value;
  if (!token) return undefined;
  const db = await database();
  const session = await db.sessions.findOne({ _id: digest(token), expires: { $gt: new Date() } });
  if (!session) return undefined;
  const staff = await db.staff.findOne({ _id: session.email, revision: session.revision }, { projection: { role: 1 } });
  return staff ? { email: staff._id, role: staff.role } : undefined;
}

export function allowed(staff: Staff, role: Role) {
  return staff.role === 'owner' || staff.role === role;
}

export async function signIn(email: string, password: string, code: string) {
  if (!storageAvailable() || email.length > 254 || password.length > 128 || !/^\d{6}$/.test(code)) return false;
  const db = await database();
  const now = Date.now();
  const window = Math.floor(now / 600_000);
  const expires = new Date((window + 1) * 600_000);
  const key = window + ':' + digest(email);
  const globalKey = window + ':all';
  const increment = (id: string) => db.limits.findOneAndUpdate({ _id: id },
    { $inc: { attempts: 1 }, $setOnInsert: { expires } }, { upsert: true, returnDocument: 'after' });
  const global = await increment(globalKey);
  if (!global || global.attempts > 80) return false;
  const account = await increment(key);
  if (!account || account.attempts > 8) return false;
  const record = await db.staff.findOne({ _id: email });
  const proof = await derive(password, record?.salt ?? 'motorbay-invalid-user', 64) as Buffer;
  if (!record || !timingSafeEqual(proof, Buffer.from(record.hash, 'hex'))) return false;
  const otp = new TOTP({ secret: record.otp, period: 30, digits: 6 });
  const delta = otp.validate({ token: code, timestamp: now, window: 1 });
  if (delta === null) return false;
  const step = Math.floor(now / 30_000) + delta;
  const token = randomBytes(32).toString('base64url');
  const accepted = await transaction(async (db, session) => {
    const updated = await db.staff.updateOne({
      _id: email, revision: record.revision, lastStep: { $lt: step },
    }, { $set: { lastStep: step } }, { session });
    if (!updated.modifiedCount) return false;
    await db.sessions.insertOne({
      _id: digest(token), email, revision: record.revision, expires: new Date(now + lifetime * 1000),
    }, { session });
    await db.limits.deleteOne({ _id: key }, { session });
    await audit(db, session, email, 'staff.sign_in', email, '');
    return true;
  });
  if (!accepted) return false;
  (await cookies()).set(cookieName, token, {
    httpOnly: true, secure: process.env.VERCEL === '1' ||
      (process.env.MOTORBAY_SECURE_COOKIE !== 'false' && process.env.NODE_ENV === 'production'),
    sameSite: 'strict', path: '/admin', maxAge: lifetime,
  });
  return true;
}

export async function signOut() {
  const jar = await cookies();
  const token = jar.get(cookieName)?.value;
  if (token && storageAvailable()) await (await database()).sessions.deleteOne({ _id: digest(token) });
  jar.set(cookieName, '', { path: '/admin', maxAge: 0 });
}
