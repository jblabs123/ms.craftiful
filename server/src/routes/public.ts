import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { rateLimit } from 'express-rate-limit';
import { EMAIL_RE, TRACKING_RE, normalizePhone, normalizeTracking } from '@craftiful/shared';
import type { CartItemInput, Product } from '@craftiful/shared';
import { db, BUCKETS } from '../supabase.ts';
import { HttpError, dbError } from '../errors.ts';
import { publicUrl, removeFiles, storeFile, upload } from '../files.ts';
import { createOwnerToken } from '../auth.ts';
import { getOrderByTracking, insertMessage, listMessages, toBuyerOrder } from '../orders.ts';
import { announceNotification, emitMessage, emitOrderUpdated } from '../realtime.ts';

export const publicRouter = Router();

const str = (v: unknown, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

// ---------------------------------------------------------------------
// Catalog
// ---------------------------------------------------------------------
publicRouter.get('/catalog/designs', async (req, res) => {
  const product = req.query.product;
  if (product !== 'sticker' && product !== 'pin') throw new HttpError(400, 'product must be sticker or pin');
  const { data, error } = await db
    .from('designs')
    .select('id, title, category, scope, image_path, is_active, created_at')
    .eq('is_active', true)
    .in('scope', [product, 'both'])
    .order('created_at', { ascending: false });
  if (error) throw dbError(error);
  res.json((data ?? []).map(({ image_path, ...d }) => ({ ...d, image_url: publicUrl(BUCKETS.catalog, image_path) })));
});

publicRouter.get('/catalog/sticker-sets', async (_req, res) => {
  const { data, error } = await db.from('sticker_sets').select('*').eq('is_active', true).order('sort_order');
  if (error) throw dbError(error);
  res.json((data ?? []).map((s) => ({ ...s, price: Number(s.price) })));
});

publicRouter.get('/catalog/pin-options', async (_req, res) => {
  const { data, error } = await db.from('pin_options').select('*').eq('is_active', true).order('sort_order');
  if (error) throw dbError(error);
  res.json((data ?? []).map((p) => ({ ...p, price: Number(p.price) })));
});

// ---------------------------------------------------------------------
// Track order box: tracking number OR owner private code.
// 5 failed tries per 15 minutes per IP.
// ---------------------------------------------------------------------
const accessLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many tries. Please wait 15 minutes and try again.' },
});

publicRouter.post('/access', accessLimiter, async (req, res) => {
  const input = str(req.body?.code, 200);
  if (!input) throw new HttpError(400, 'Enter a tracking number.');

  const tracking = normalizeTracking(input);
  if (TRACKING_RE.test(tracking)) {
    const { data, error } = await db.from('orders').select('tracking_number').eq('tracking_number', tracking).maybeSingle();
    if (error) throw dbError(error);
    if (!data) throw new HttpError(404, 'No order found with that tracking number.');
    res.json({ kind: 'order', trackingNumber: data.tracking_number });
    return;
  }

  const { data: s, error } = await db.from('owner_settings').select('code_hash, session_version').eq('id', 1).single();
  if (error || !s) throw new HttpError(500, 'Owner settings are missing.');
  if (!(await bcrypt.compare(input, s.code_hash))) {
    throw new HttpError(404, 'No order found with that tracking number.');
  }
  const { token, expiresAt } = createOwnerToken(s.session_version);
  res.json({ kind: 'owner', token, expiresAt });
});

// ---------------------------------------------------------------------
// Create order (multipart): customer JSON + items JSON + design files
// ---------------------------------------------------------------------
function parseJson<T>(raw: unknown, what: string): T {
  try {
    return JSON.parse(String(raw)) as T;
  } catch {
    throw new HttpError(400, `Invalid ${what}.`);
  }
}

publicRouter.post('/orders', upload.array('designs', 50), async (req, res) => {
  const customer = parseJson<{ name?: string; email?: string; phone?: string }>(req.body.customer, 'contact details');
  const items = parseJson<CartItemInput[]>(req.body.items, 'cart');
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];

  const name = str(customer.name, 120);
  const email = str(customer.email, 200).toLowerCase();
  const phone = normalizePhone(str(customer.phone, 30));
  if (!name) throw new HttpError(400, 'Enter your name.');
  if (!EMAIL_RE.test(email)) throw new HttpError(400, 'Enter a valid email address.');
  if (!phone) throw new HttpError(400, 'Enter a PH mobile number like 09XX XXX XXXX.');
  if (!Array.isArray(items) || items.length === 0) throw new HttpError(400, 'Your cart is empty.');
  if (items.length > 50) throw new HttpError(400, 'Too many items in one order (max 50).');

  // Upload buyer designs first; if the order fails they are removed again.
  const uploaded: string[] = [];
  try {
    const pathByIndex = new Map<number, string>();
    const folder = `${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}`;
    for (const item of items) {
      const idx = item.upload_index;
      if (idx === null || idx === undefined || pathByIndex.has(idx)) continue;
      const file = files[idx];
      if (!file) throw new HttpError(400, 'A design file is missing. Please upload it again.');
      const path = await storeFile(BUCKETS.buyerDesigns, folder, file, true);
      uploaded.push(path);
      pathByIndex.set(idx, path);
    }

    // Prices are NOT sent: create_order() loads each price from the database.
    const rpcItems = items.map((it) => {
      const product: Product = it.product === 'pin' ? 'pin' : 'sticker';
      return {
        product,
        design_id: it.upload_index != null ? null : it.design_id ?? null,
        uploaded_design_path: it.upload_index != null ? pathByIndex.get(it.upload_index) ?? null : null,
        sticker_set_id: product === 'sticker' ? it.sticker_set_id ?? null : null,
        pin_option_id: product === 'pin' ? it.pin_option_id ?? null : null,
        quantity: Math.trunc(Number(it.quantity)),
        note: str(it.note, 500) || null,
      };
    });

    const { data, error } = await db
      .rpc('create_order', { p_customer: { name, email, phone }, p_items: rpcItems })
      .single<{ order_id: string; tracking_number: string; total: number }>();
    if (error) throw dbError(error);

    void announceNotification(data.order_id, 'new_order');
    res.status(201).json({ trackingNumber: data.tracking_number, total: Number(data.total) });
  } catch (err) {
    await removeFiles(BUCKETS.buyerDesigns, uploaded);
    throw err;
  }
});

// ---------------------------------------------------------------------
// Order status, payment, chat (keyed by tracking number)
// ---------------------------------------------------------------------
function trackingParam(raw: string | string[] | undefined): string {
  const tracking = normalizeTracking(String(raw ?? ''));
  if (!TRACKING_RE.test(tracking)) throw new HttpError(404, 'No order found with that tracking number.');
  return tracking;
}

publicRouter.get('/orders/:tracking', async (req, res) => {
  const order = await getOrderByTracking(trackingParam(req.params.tracking));
  res.json(await toBuyerOrder(order));
});

publicRouter.post('/orders/:tracking/payment', upload.single('proof'), async (req, res) => {
  const order = await getOrderByTracking(trackingParam(req.params.tracking));
  const refNo = str(req.body.reference_no, 100);
  if (order.status !== 'approved') throw new HttpError(409, 'Payment can only be sent after the owner approves the order.');
  if (order.payment_status === 'submitted') throw new HttpError(409, 'Your payment proof is already waiting for the owner to check.');
  if (order.payment_status === 'verified') throw new HttpError(409, 'Your payment is already verified.');
  if (!req.file) throw new HttpError(400, 'Attach a screenshot of your payment.');
  if (!refNo) throw new HttpError(400, 'Enter the reference number of your payment.');

  const path = await storeFile(BUCKETS.paymentProofs, order.id, req.file, true);
  const { data, error } = await db
    .from('orders')
    .update({ payment_status: 'submitted', payment_proof_path: path, payment_ref_no: refNo })
    .eq('id', order.id)
    .eq('status', 'approved')
    .in('payment_status', ['unpaid', 'invalid'])
    .select('*')
    .maybeSingle();
  if (error || !data) {
    await removeFiles(BUCKETS.paymentProofs, [path]);
    if (error) throw dbError(error);
    throw new HttpError(409, 'This order changed. Please refresh the page.');
  }
  emitOrderUpdated(data);
  void announceNotification(order.id, 'payment_proof');
  res.json(await toBuyerOrder(data));
});

publicRouter.get('/orders/:tracking/messages', async (req, res) => {
  const order = await getOrderByTracking(trackingParam(req.params.tracking));
  res.json(await listMessages(order.id, 'buyer'));
});

publicRouter.post('/orders/:tracking/messages', upload.single('attachment'), async (req, res) => {
  const order = await getOrderByTracking(trackingParam(req.params.tracking));
  const body = str(req.body.body, 2000) || null;
  if (!body && !req.file) throw new HttpError(400, 'Type a message or attach a file.');
  const path = req.file ? await storeFile(BUCKETS.chatFiles, order.id, req.file, true) : null;
  const message = await insertMessage(order.id, 'buyer', body, path);
  emitMessage(order, message);
  void announceNotification(order.id, 'new_message');
  res.status(201).json(message);
});
