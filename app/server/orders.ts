import { MongoServerError } from 'mongodb';
import { createHash, randomUUID } from 'node:crypto';
import { fit, vehicles, zones } from '../catalog';
import { audit, database, transaction, type OrderRow } from './database';

const digest = (value: string) => createHash('sha256').update(value).digest('hex');
type Line = { id: string; variant: number; vehicle: string; quantity: number };
type Input = { attempt: string; lines: Line[]; pickup: boolean; zone: string; name: string; phone: string; email: string; address: string; expected: number };
export type Snapshot = {
  lines: (Line & { name: string; code: string; label: string; unitMinor: number })[];
  name: string; phone: string; email?: string; address: string; zone: string; pickup: boolean;
  subtotalMinor: number; shippingMinor: number; totalMinor: number; created: string;
  tracking?: string;
};


export class StoreError extends Error {}

function valid(input: Input) {
  return input && typeof input.attempt === 'string' && /^[a-f0-9-]{36}$/.test(input.attempt) &&
    typeof input.pickup === 'boolean' && Array.isArray(input.lines) && input.lines.length > 0 && input.lines.length <= 50 &&
    typeof input.name === 'string' && input.name.trim().length > 0 && input.name.length <= 100 &&
    typeof input.phone === 'string' && /^\+?[0-9 .-]{8,20}$/.test(input.phone) && input.phone.replace(/\D/g, '').length >= 8 &&
    typeof input.email === 'string' && input.email.length <= 254 && (!input.email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) &&
    typeof input.address === 'string' && input.address.length <= 200 &&
    (input.pickup || (input.address.trim() && zones.some(zone => zone.id === input.zone))) &&
    Number.isSafeInteger(input.expected) && input.lines.every(line => line &&
      typeof line.id === 'string' && line.id.length <= 100 && Number.isInteger(line.variant) && line.variant >= 0 &&
      Number.isInteger(line.quantity) && line.quantity > 0 && line.quantity <= 100 &&
      (line.vehicle === '' || vehicles.some(vehicle => vehicle.id === line.vehicle)));
}

function receipt(row: OrderRow, token: string) {
  const { snapshot } = row;
  return { ref: row._id, total: snapshot.totalMinor / 100, pickup: snapshot.pickup, placedAt: snapshot.created, status: row.status, tracking: snapshot.tracking, token };
}

export async function placeOrder(input: Input) {
  if (!valid(input)) throw new StoreError('Check your checkout details and try again.');
  const payload = digest(JSON.stringify(input));
  const attempt = digest(input.attempt);
  const token = digest('motorbay-order:' + input.attempt);
  function replay(existing: OrderRow) {
    if (existing.payload !== payload) throw new StoreError('Checkout details changed. Review your order again.');
    return receipt(existing, token);
  }
  return transaction(async (db, session) => {
    const existing = await db.orders.findOne({ attempt }, { session });
    if (existing) return replay(existing);
    const entries = await db.catalog.find({ _id: { $in: input.lines.map(line => line.id) } }, { session }).toArray();
    const records = new Map(entries.map(entry => [entry.id, entry]));
    const touched = new Set<string>();
    const lines = input.lines.map(line => {
      const entry = records.get(line.id);
      const option = entry?.product.variants[line.variant];
      if (!entry?.published || entry.product.restricted || !option || option.stock < line.quantity || fit(entry.product, line.vehicle) === 'excluded') {
        throw new StoreError('An item is unavailable or does not fit. Refresh your cart and review the selection.');
      }
      option.stock -= line.quantity;
      touched.add(entry.id);
      return { ...line, name: entry.product.name, code: entry.product.code, label: option.label, unitMinor: Math.round(option.price * 100) };
    });
    const subtotalMinor = lines.reduce((sum, line) => sum + line.unitMinor * line.quantity, 0);
    const shippingMinor = input.pickup ? 0 : (zones.find(zone => zone.id === input.zone)?.fee ?? 0) * 100;
    const totalMinor = subtotalMinor + shippingMinor;
    if (totalMinor !== input.expected) throw new StoreError('The price changed. Refresh your cart and review the new total.');
    const snapshot: Snapshot = {
      lines, subtotalMinor, shippingMinor, totalMinor, name: input.name.trim(), phone: input.phone,
      email: input.email || undefined, address: input.pickup ? '' : input.address.trim(), zone: input.pickup ? '' : input.zone,
      pickup: input.pickup, created: new Date().toISOString(),
    };
    const ref = 'MB-' + randomUUID().slice(0, 12).toUpperCase();
    for (const id of touched) {
      await db.catalog.updateOne({ _id: id }, { $set: { product: records.get(id)!.product }, $inc: { version: 1 } }, { session });
    }
    const row: OrderRow = { _id: ref, attempt, payload, token: digest(token), status: 'pending', version: 1, snapshot };
    await db.orders.insertOne(row, { session });
    await audit(db, session, 'guest', 'order.placed', ref, 'Stock reserved');
    return receipt(row, token);
  }).catch(async error => {
    if (error instanceof MongoServerError && error.code === 11000) {
      const existing = await (await database()).orders.findOne({ attempt });
      if (existing) return replay(existing);
    }
    throw error;
  });
}

export async function lookupOrder(ref: string, token: string) {
  if (!/^MB-[A-F0-9-]{12}$/.test(ref) || !/^[a-f0-9]{64}$/.test(token)) return undefined;
  const row = await (await database()).orders.findOne({ _id: ref, token: digest(token) });
  return row ? receipt(row, token) : undefined;
}

export async function orderRows() {
  return (await database()).orders.find({}, { projection: { payload: 0, token: 0, attempt: 0 } })
    .sort({ 'snapshot.created': -1 }).map(row => ({
      ref: row._id, status: row.status, version: row.version, snapshot: row.snapshot,
    })).toArray();
}

export function nextStatuses(status: string, pickup: boolean) {
  const progression: Record<string, string[]> = {
    pending: ['confirmed', 'cancelled'], confirmed: ['packing', 'cancelled'],
    packing: [pickup ? 'ready' : 'dispatched', 'cancelled'],
    ready: ['collected', 'cancelled'], dispatched: ['delivered'],
  };
  return progression[status] ?? [];
}

export async function changeOrder(actor: string, ref: string, version: number, status: string, reason: string, tracking: string) {
  await transaction(async (db, session) => {
    const order = await db.orders.findOne({ _id: ref }, { session });
    if (!order || order.version !== version) throw new StoreError('This order changed. Reload and try again.');
    const { snapshot } = order;
    if (!nextStatuses(order.status, snapshot.pickup).includes(status)) throw new StoreError('That order transition is unavailable.');
    if (status === 'dispatched') {
      if (!tracking) throw new StoreError('Enter the shipment tracking reference.');
      snapshot.tracking = tracking;
    }
    if (status === 'cancelled') {
      const entries = await db.catalog.find({ _id: { $in: snapshot.lines.map(line => line.id) } }, { session }).toArray();
      const catalog = new Map(entries.map(row => [row.id, row.product]));
      const touched = new Set<string>();
      for (const line of snapshot.lines) {
        const option = catalog.get(line.id)?.variants[line.variant];
        if (!option) throw new StoreError('A reserved variant is missing.');
        option.stock += line.quantity;
        touched.add(line.id);
      }
      for (const id of touched) {
        await db.catalog.updateOne({ _id: id }, { $set: { product: catalog.get(id)! }, $inc: { version: 1 } }, { session });
      }
    }
    await db.orders.updateOne({ _id: ref }, { $set: { status, snapshot }, $inc: { version: 1 } }, { session });
    await audit(db, session, actor, 'order.' + status, ref, reason);
  });
}
