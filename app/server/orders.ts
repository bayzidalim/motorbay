import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { fit, vehicles, zones } from '../catalog';
import { audit, catalogRows, database, transaction } from './database';

const digest = (value: string) => createHash('sha256').update(value).digest('hex');
type Line = { id: string; variant: number; vehicle: string; quantity: number };
type Input = { attempt: string; lines: Line[]; pickup: boolean; zone: string; name: string; phone: string; email: string; address: string; expected: number };
export type Snapshot = {
  lines: (Line & { name: string; code: string; label: string; unitMinor: number })[];
  name: string; phone: string; email?: string; address: string; zone: string; pickup: boolean;
  subtotalMinor: number; shippingMinor: number; totalMinor: number; created: string;
  tracking?: string;
};
type OrderRow = { ref: string; payload: string; token: string; status: string; version: number; snapshot: string };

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
  const snapshot = JSON.parse(row.snapshot) as Snapshot;
  return { ref: row.ref, total: snapshot.totalMinor / 100, pickup: snapshot.pickup, placedAt: snapshot.created, status: row.status, tracking: snapshot.tracking, token };
}

export function placeOrder(input: Input) {
  if (!valid(input)) throw new StoreError('Check your checkout details and try again.');
  const payload = digest(JSON.stringify(input));
  return transaction(db => {
    const existing = db.prepare('SELECT * FROM orders WHERE attempt = ?').get(digest(input.attempt)) as OrderRow | undefined;
    // The random checkout attempt is also the capability seed for retries.
    const token = digest('motorbay-order:' + input.attempt);
    if (existing) {
      if (existing.payload !== payload) throw new StoreError('Checkout details changed. Review your order again.');
      return receipt(existing, token);
    }
    const records = new Map(catalogRows(db).map(entry => [entry.id, entry]));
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
    const save = db.prepare('UPDATE catalog SET product = ?, version = version + 1 WHERE id = ?');
    for (const id of touched) save.run(JSON.stringify(records.get(id)!.product), id);
    const row = { ref, status: 'pending', snapshot: JSON.stringify(snapshot) };
    db.prepare('INSERT INTO orders (ref, attempt, payload, token, status, snapshot) VALUES (?, ?, ?, ?, ?, ?)')
      .run(ref, digest(input.attempt), payload, digest(token), row.status, row.snapshot);
    audit(db, 'guest', 'order.placed', ref, 'Stock reserved');
    return receipt({ ...row, payload, token: '', version: 1 }, token);
  });
}

export function lookupOrder(ref: string, token: string) {
  if (!/^MB-[A-F0-9-]{12}$/.test(ref) || !/^[a-f0-9]{64}$/.test(token)) return undefined;
  const row = database().prepare('SELECT * FROM orders WHERE ref = ? AND token = ?').get(ref, digest(token)) as OrderRow | undefined;
  return row ? receipt(row, token) : undefined;
}

export function orderRows() {
  return (database().prepare('SELECT * FROM orders ORDER BY rowid DESC').all() as OrderRow[])
    .map(row => ({ ref: row.ref, status: row.status, version: row.version, snapshot: JSON.parse(row.snapshot) as Snapshot }));
}

export function nextStatuses(status: string, pickup: boolean) {
  const progression: Record<string, string[]> = {
    pending: ['confirmed', 'cancelled'], confirmed: ['packing', 'cancelled'],
    packing: [pickup ? 'ready' : 'dispatched', 'cancelled'],
    ready: ['collected', 'cancelled'], dispatched: ['delivered'],
  };
  return progression[status] ?? [];
}

export function changeOrder(actor: string, ref: string, version: number, status: string, reason: string, tracking: string) {
  transaction(db => {
    const order = db.prepare('SELECT * FROM orders WHERE ref = ?').get(ref) as OrderRow | undefined;
    if (!order || order.version !== version) throw new StoreError('This order changed. Reload and try again.');
    const snapshot = JSON.parse(order.snapshot) as Snapshot;
    if (!nextStatuses(order.status, snapshot.pickup).includes(status)) throw new StoreError('That order transition is unavailable.');
    if (status === 'dispatched') {
      if (!tracking) throw new StoreError('Enter the shipment tracking reference.');
      snapshot.tracking = tracking;
    }
    if (status === 'cancelled') {
      const catalog = new Map(catalogRows(db).map(row => [row.id, row.product]));
      const touched = new Set<string>();
      for (const line of snapshot.lines) {
        const option = catalog.get(line.id)?.variants[line.variant];
        if (!option) throw new StoreError('A reserved variant is missing.');
        option.stock += line.quantity;
        touched.add(line.id);
      }
      for (const id of touched) db.prepare('UPDATE catalog SET product = ?, version = version + 1 WHERE id = ?')
        .run(JSON.stringify(catalog.get(id)), id);
    }
    db.prepare('UPDATE orders SET status = ?, snapshot = ?, version = version + 1 WHERE ref = ?')
      .run(status, JSON.stringify(snapshot), ref);
    audit(db, actor, 'order.' + status, ref, reason);
  });
}
