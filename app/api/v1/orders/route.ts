import { randomUUID } from 'node:crypto';
import { lookupOrder, placeOrder, StoreError } from '../../../server/orders';

import { storageAvailable } from '../../../server/database';

const headers = { 'Cache-Control': 'no-store' };

function unavailable() {
  return Response.json({ code: 'ORDER_UNAVAILABLE', message: 'Order storage is unavailable.' }, { status: 503, headers });
}

export async function POST(request: Request) {
  if (!storageAvailable()) return unavailable();
  try {
    const body = await request.text();
    if (body.length > 32_000) return Response.json({ code: 'INVALID_ORDER', message: 'Order is too large.' }, { status: 413, headers });
    const order = await placeOrder(JSON.parse(body));
    return Response.json(order, { status: 201, headers });
  } catch (error) {
    const known = error instanceof StoreError || error instanceof SyntaxError;
    return Response.json({
      code: known ? 'ORDER_REJECTED' : 'ORDER_UNAVAILABLE', requestId: randomUUID(),
      message: error instanceof StoreError ? error.message : 'Unable to submit this order.',
    }, { status: known ? 422 : 500, headers });
  }
}

export async function GET(request: Request) {
  if (!storageAvailable()) return unavailable();
  const ref = new URL(request.url).searchParams.get('ref') ?? '';
  const token = request.headers.get('Authorization')?.slice(7) ?? '';
  const order = await lookupOrder(ref, token).catch(() => null);
  if (order === null) return unavailable();
  return order ? Response.json(order, { headers }) : Response.json({ code: 'ORDER_NOT_FOUND' }, { status: 404, headers });
}
