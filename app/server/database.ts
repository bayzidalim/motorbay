import { MongoClient, type ClientSession } from 'mongodb';
import { products, type Product } from '../catalog';
import type { Snapshot } from './orders';
import type { Role } from './staff';

export type CatalogRow = { _id: string; id: string; codeKey: string; product: Product; published: boolean; version: number; position: number };
export type OrderRow = { _id: string; attempt: string; payload: string; token: string; status: string; version: number; snapshot: Snapshot };
export type StaffRow = { _id: string; hash: string; salt: string; otp: string; role: Role; lastStep: number; revision: string };

let connection: Promise<Awaited<ReturnType<typeof connect>>> | undefined;
export const partCodeKey = (code: string) => code.toLowerCase().replace(/[^a-z0-9]/g, '');

export function storageAvailable() {
  return Boolean(process.env.MONGODB_URI?.trim());
}

async function connect() {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) throw new Error('Motorbay database is not configured.');
  const client = new MongoClient(uri, { maxPoolSize: 10, serverSelectionTimeoutMS: 5000, appName: 'motorbay' });
  try {
    const db = client.db(process.env.MONGODB_DB?.trim() || 'motorbay');
    const collections = {
      catalog: db.collection<CatalogRow>('catalog'),
      orders: db.collection<OrderRow>('orders'),
      staff: db.collection<StaffRow>('staff'),
      sessions: db.collection<{ _id: string; email: string; revision: string; expires: Date }>('staff_sessions'),
      limits: db.collection<{ _id: string; attempts: number; expires: Date }>('login_limits'),
      audit: db.collection<{ actor: string; action: string; subject: string; detail: string; time: Date }>('audit'),
    };
    await Promise.all([
      collections.catalog.createIndex({ codeKey: 1 }, { unique: true }),
      collections.orders.createIndex({ attempt: 1 }, { unique: true }),
      collections.orders.createIndex({ 'snapshot.created': -1 }),
      collections.sessions.createIndex({ expires: 1 }, { expireAfterSeconds: 0 }),
      collections.limits.createIndex({ expires: 1 }, { expireAfterSeconds: 0 }),
      collections.audit.createIndex({ time: -1 }),
    ]);
    for (const [position, product] of products.entries()) {
      await collections.catalog.updateOne(
        { _id: product.id },
        { $setOnInsert: { id: product.id, codeKey: partCodeKey(product.code), product, published: true, version: 1, position } },
        { upsert: true },
      );
    }
    return { client, ...collections };
  } catch (error) {
    await client.close();
    throw error;
  }
}

export function database() {
  connection ??= connect().catch(error => {
    connection = undefined;
    throw error;
  });
  return connection;
}

type Store = Awaited<ReturnType<typeof database>>;
export async function transaction<T>(work: (db: Store, session: ClientSession) => Promise<T>) {
  const db = await database();
  return db.client.withSession(session => session.withTransaction(() => work(db, session), {
    readConcern: { level: 'snapshot' },
    writeConcern: { w: 'majority' },
  }));
}

export async function catalogRows() {
  return (await database()).catalog.find().sort({ position: 1, _id: 1 }).toArray();
}

export async function publicCatalog() {
  if (!storageAvailable()) return products;
  return (await database()).catalog.find({ published: true }).sort({ position: 1, _id: 1 })
    .map(row => row.product).toArray();
}

export async function audit(db: Store, session: ClientSession, actor: string, action: string, subject: string, detail: string) {
  await db.audit.insertOne({ actor, action, subject, detail, time: new Date() }, { session });
}
