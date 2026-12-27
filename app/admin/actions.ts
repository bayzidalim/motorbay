'use server';

import { MongoServerError } from 'mongodb';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { categories, products, vehicles, type Product } from '../catalog';
import { audit, partCodeKey, transaction } from '../server/database';
import { allowed, currentStaff, signIn, signOut, type Role } from '../server/staff';
import { changeOrder, StoreError } from '../server/orders';

const images = [...new Set(products.map(product => product.image))];
const text = (data: FormData, key: string) => String(data.get(key) ?? '').trim();
const integer = (data: FormData, key: string, min: number, max: number) => {
  const value = Number(text(data, key));
  if (!text(data, key) || !Number.isSafeInteger(value) || value < min || value > max) {
    throw new StoreError('Enter a valid ' + key + '.');
  }
  return value;
};

export async function login(data: FormData) {
  const valid = await signIn(text(data, 'email').toLowerCase(), String(data.get('password') ?? ''), text(data, 'code')).catch(() => false);
  redirect(valid ? '/admin' : '/admin?error=signin');
}

export async function logout() {
  await signOut();
  redirect('/admin');
}

async function mutate(role: Role, section: string, work: (actor: string) => Promise<void>) {
  const staff = await currentStaff();
  if (!staff || !allowed(staff, role)) redirect('/admin?error=permission');
  try {
    await work(staff.email);
    revalidatePath('/', 'layout');
  } catch (error) {
    const message = error instanceof StoreError ? error.message : error instanceof MongoServerError && error.code === 11000
      ? 'That product slug or part code is already in use.' : 'The change could not be saved.';
    redirect('/admin?section=' + section + '&error=' + encodeURIComponent(message));
  }
  redirect('/admin?section=' + section + '&saved=1');
}

export async function saveProduct(data: FormData) {
  return mutate('catalog', 'products', actor => transaction(async (db, session) => {
    const id = text(data, 'id');
    const name = text(data, 'name');
    const bn = text(data, 'bn');
    const brand = text(data, 'brand');
    const code = text(data, 'code');
    const image = text(data, 'image');
    const category = categories.find(item => item.id === text(data, 'category'))?.id;
    const selectedVehicles = data.getAll('vehicles').map(String);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || id.length > 80 || !name || name.length > 160 ||
      !bn || bn.length > 160 || !brand || brand.length > 60 || !/^[a-z0-9 ._-]{1,50}$/i.test(code) ||
      !image || !images.includes(image) || !category || selectedVehicles.some(id => !vehicles.some(vehicle => vehicle.id === id))) {
      throw new StoreError('Check the product fields.');
    }
    const entry = await db.catalog.findOne({ _id: id }, { session });
    const version = integer(data, 'version', 0, Number.MAX_SAFE_INTEGER);
    if ((entry?.version ?? 0) !== version) throw new StoreError('The product changed. Reload and try again.');
    const codeKey = partCodeKey(code);
    if (!codeKey) throw new StoreError('Enter a valid part code.');
    const variants = (entry?.product.variants ?? []).map((option, index) => ({
      ...option, label: text(data, 'label' + index), bn: text(data, 'labelBn' + index),
      price: integer(data, 'price' + index, 1, 10_000_000),
    }));
    if (text(data, 'newLabel')) variants.push({
      label: text(data, 'newLabel'), bn: text(data, 'newLabelBn'), stock: 0,
      price: integer(data, 'newPrice', 1, 10_000_000),
    });
    const restricted = entry?.product.restricted ?? false;
    if ((!restricted && !variants.length) || variants.length > 20 || variants.some(option => !option.label || !option.bn || option.label.length > 80 || option.bn.length > 80)) {
      throw new StoreError('Add a valid option with labels in both languages.');
    }
    const product: Product = {
      id, name, bn, brand, code, category, image, restricted, variants,
      rating: entry?.product.rating, vehicles: selectedVehicles.length ? selectedVehicles : undefined,
    };
    const published = data.has('published');
    if (entry) await db.catalog.updateOne({ _id: id }, { $set: { product, published, codeKey }, $inc: { version: 1 } }, { session });
    else await db.catalog.insertOne({ _id: id, id, product, published, codeKey, version: 1, position: Date.now() }, { session });
    await audit(db, session, actor, 'catalog.saved', id, JSON.stringify({ before: entry?.product ?? null, published }));
  }));
}

export async function adjustStock(data: FormData) {
  return mutate('operations', 'inventory', actor => transaction(async (db, session) => {
    const id = text(data, 'id');
    const entry = await db.catalog.findOne({ _id: id }, { session });
    if (!entry || entry.version !== Number(text(data, 'version'))) throw new StoreError('The stock changed. Reload and try again.');
    const index = integer(data, 'variant', 0, entry.product.variants.length - 1);
    const available = integer(data, 'available', 0, 1_000_000);
    const reason = text(data, 'reason');
    if (!reason || reason.length > 240 || !data.has('confirmed')) throw new StoreError('Enter a reason and confirm the adjustment.');
    const option = entry.product.variants[index];
    const before = option.stock;
    option.stock = available;
    await db.catalog.updateOne({ _id: id }, { $set: { product: entry.product }, $inc: { version: 1 } }, { session });
    await audit(db, session, actor, 'stock.adjusted', id, JSON.stringify({ variant: index, before, available, reason }));
  }));
}

export async function updateOrder(data: FormData) {
  return mutate('operations', 'orders', async actor => {
    const reason = text(data, 'reason');
    const tracking = text(data, 'tracking');
    if (!reason || reason.length > 240 || tracking.length > 100) throw new StoreError('Enter a reason for the change.');
    await changeOrder(actor, text(data, 'ref'), integer(data, 'version', 1, Number.MAX_SAFE_INTEGER), text(data, 'status'), reason, tracking);
  });
}
