import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { products, type Product } from '../catalog';

let connection: DatabaseSync | undefined;

export function storageAvailable() {
  return process.env.VERCEL !== '1' && process.env.VERCEL_ENV === undefined && process.cwd() !== '/var/task';
}

export function database() {
  if (!storageAvailable()) throw new Error('Persistent storage is unavailable on this deployment.');
  if (connection) return connection;
  const path = resolve(/* turbopackIgnore: true */ process.env.MOTORBAY_DB_PATH || '.motorbay/store.sqlite');
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS catalog (id TEXT PRIMARY KEY, product TEXT NOT NULL, published INTEGER NOT NULL, version INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS orders (ref TEXT PRIMARY KEY, attempt TEXT UNIQUE NOT NULL, payload TEXT NOT NULL, token TEXT NOT NULL, status TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, snapshot TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS staff (email TEXT PRIMARY KEY, hash TEXT NOT NULL, salt TEXT NOT NULL, otp TEXT NOT NULL, role TEXT NOT NULL, last_step INTEGER NOT NULL DEFAULT -1);
    CREATE TABLE IF NOT EXISTS staff_sessions (token TEXT PRIMARY KEY, email TEXT NOT NULL REFERENCES staff(email) ON DELETE CASCADE, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS login_limits (key TEXT PRIMARY KEY, attempts INTEGER NOT NULL, reset INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL, subject TEXT NOT NULL, detail TEXT NOT NULL, time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
  `);
  const seed = db.prepare('INSERT OR IGNORE INTO catalog (id, product, published) VALUES (?, ?, 1)');
  for (const product of products) seed.run(product.id, JSON.stringify(product));
  connection = db;
  return db;
}

export function transaction<T>(work: (db: DatabaseSync) => T) {
  const db = database();
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work(db);
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

type CatalogRow = { id: string; product: string; published: number; version: number };
export function catalogRows(db = database()) {
  return (db.prepare('SELECT * FROM catalog ORDER BY rowid').all() as CatalogRow[])
    .map(row => ({ ...row, product: JSON.parse(row.product) as Product }));
}

export function publicCatalog() {
  if (!storageAvailable()) return products;
  return catalogRows().filter(row => row.published).map(row => row.product);
}

export function audit(db: DatabaseSync, actor: string, action: string, subject: string, detail: string) {
  db.prepare('INSERT INTO audit (actor, action, subject, detail) VALUES (?, ?, ?, ?)').run(actor, action, subject, detail);
}
