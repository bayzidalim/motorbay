import nextEnv from '@next/env';
import { randomBytes, randomUUID, scryptSync } from 'node:crypto';
import { MongoClient, MongoServerError } from 'mongodb';
import { Secret, TOTP } from 'otpauth';

nextEnv.loadEnvConfig(process.cwd());
const [emailInput, role, reset] = process.argv.slice(2);
const email = emailInput?.trim().toLowerCase();
const password = process.env.MOTORBAY_STAFF_PASSWORD;
const uri = process.env.MONGODB_URI?.trim();
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !['owner', 'catalog', 'operations', 'finance'].includes(role) ||
    (reset !== undefined && reset !== '--reset') ||
    !password || password.length < 14 || password.length > 128 || !uri) {
  console.error('Set MONGODB_URI and MOTORBAY_STAFF_PASSWORD (14–128 characters), then run npm run staff -- email role [--reset]');
  process.exit(1);
}

const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
try {
  const staff = client.db(process.env.MONGODB_DB?.trim() || 'motorbay').collection('staff');
  const salt = randomBytes(16).toString('hex');
  const otp = new TOTP({ issuer: 'Motorbay', label: email, secret: new Secret({ size: 20 }) });
  const account = { hash: scryptSync(password, salt, 64).toString('hex'), salt, otp: otp.secret.base32, role, lastStep: -1, revision: randomUUID() };
  if (reset === '--reset') {
    const updated = await staff.updateOne({ _id: email }, { $set: account });
    if (!updated.matchedCount) throw new Error('Staff account not found.');
  } else {
    await staff.insertOne({ _id: email, ...account });
  }
  console.log('Enter this setup key in your authenticator app using a time-based, six-digit account:');
  console.log(otp.secret.base32);
} catch (error) {
  console.error(error instanceof MongoServerError && error.code === 11000
    ? 'That account already exists. Use --reset to rotate its credentials and revoke existing sessions.'
    : 'Staff setup failed. Check your Atlas URI, access permissions, network access, and account email.');
  process.exitCode = 1;
} finally {
  await client.close();
}
