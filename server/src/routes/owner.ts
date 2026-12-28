import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { ALL_STATUSES, EMAIL_RE, normalizePhone } from '@craftiful/shared';
import type { DesignScope, OrderStatus, OwnerSummary } from '@craftiful/shared';
import { db, BUCKETS } from '../supabase.ts';
import { HttpError, dbError } from '../errors.ts';
import { publicUrl, removeFiles, signedUrl, storeFile, upload } from '../files.ts';
import { createOwnerToken, requireOwner } from '../auth.ts';
import { getOrderById, insertMessage, listMessages, toOwnerOrder } from '../orders.ts';
import type { OrderRow } from '../orders.ts';
import { loadPage, pageParam } from '../paging.ts';
import { emitMessage, emitOrderUpdated } from '../realtime.ts';

export const ownerRouter = Router();
ownerRouter.use(requireOwner);

const str = (v: unknown, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
/** Keeps only characters that are safe inside a PostgREST or() filter. */
const searchText = (v: unknown) => str(v, 100).replace(/[^\p{L}\p{N}@.\- ]/gu, '').trim();
/** Midnight in the Philippines at the start of a YYYY-MM-DD day (plus `addDays`), or null if no date was given. */
function manilaMidnight(v: unknown, addDays = 0): string | null {
  const day = str(v, 10);
  if (!day) return null;
  const at = /^\d{4}-\d{2}-\d{2}$/.test(day) ? Date.parse(`${day}T00:00:00+08:00`) : NaN;
  if (Number.isNaN(at)) throw new HttpError(400, 'That date is not valid.');
  return new Date(at + addDays * 86_400_000).toISOString();
}
const SCOPES: DesignScope[] = ['sticker', 'pin', 'both'];

/** Start of today in the Philippines (UTC+8, no daylight saving). */
function startOfTodayManila(now = new Date()): string {
  const manila = new Date(now.getTime() + 8 * 3600_000);
  const midnightUtc = Date.UTC(manila.getUTCFullYear(), manila.getUTCMonth(), manila.getUTCDate()) - 8 * 3600_000;
  return new Date(midnightUtc).toISOString();
}

// ---------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------
ownerRouter.get('/summary', async (_req, res) => {
  const [counts, today, waitingPayment, unreadNotes, unreadMsgs] = await Promise.all([
    db.from('order_status_summary').select('status, count'),
    db.from('orders').select('id', { count: 'exact', head: true }).gte('created_at', startOfTodayManila()),
    db.from('orders').select('id', { count: 'exact', head: true }).eq('status', 'approved').eq('payment_status', 'submitted'),
    db.from('notifications').select('id', { count: 'exact', head: true }).eq('is_read', false),
    db.from('messages').select('id', { count: 'exact', head: true }).eq('sender', 'buyer').is('read_at', null),
  ]);
  for (const r of [counts, today, waitingPayment, unreadNotes, unreadMsgs]) if (r.error) throw dbError(r.error);

  const byStatus = Object.fromEntries(ALL_STATUSES.map((s) => [s, 0])) as Record<OrderStatus, number>;
  for (const row of counts.data ?? []) byStatus[row.status as OrderStatus] = row.count;

  const summary: OwnerSummary = {
    counts: byStatus,
    today_new_orders: today.count ?? 0,
    // Needs her: new orders to accept, payment proofs to check, and orders being made.
    waiting_on_owner: byStatus.pending + (waitingPayment.count ?? 0) + byStatus.in_production,
    unread_notifications: unreadNotes.count ?? 0,
    unread_messages: unreadMsgs.count ?? 0,
  };
  res.json(summary);
});

// ---------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------
ownerRouter.get('/orders', async (req, res) => {
  const status = str(req.query.status, 30) as OrderStatus | '';
  const q = searchText(req.query.q);
  const from = manilaMidnight(req.query.from);
  const before = manilaMidnight(req.query.to, 1); // the end day is included

  if (status && !ALL_STATUSES.includes(status)) throw new HttpError(400, 'Unknown status.');

  const build = () => {
    let query = db
      .from('orders')
      .select(
        'id, tracking_number, customer_name, customer_email, customer_phone, status, payment_status, total, created_at, order_items(count)',
        { count: 'exact' },
      )
      .order('created_at', { ascending: false })
      .order('id');
    if (status) query = query.eq('status', status);
    if (from) query = query.gte('created_at', from);
    if (before) query = query.lt('created_at', before);
    if (!q) return query;
    const phone = q.replace(/\D/g, '');
    const parts = [`tracking_number.ilike."*${q}*"`, `customer_name.ilike."*${q}*"`, `customer_email.ilike."*${q}*"`];
    if (phone.length >= 4) parts.push(`customer_phone.ilike."*${phone}*"`);
    return query.or(parts.join(','));
  };
  type Row = NonNullable<Awaited<ReturnType<typeof build>>['data']>[number];
  const toItem = ({ order_items, ...o }: Row) => ({
    ...o,
    total: Number(o.total),
    item_count: (order_items as unknown as { count: number }[])[0]?.count ?? 0,
  });

  const page = pageParam(req.query.page);
  if (page !== null) {
    res.json(await loadPage(build, page, toItem));
    return;
  }
  const { data, error } = await build().limit(200);
  if (error) throw dbError(error);
  res.json((data ?? []).map(toItem));
});

ownerRouter.get('/orders/:id', async (req, res) => {
  res.json(await toOwnerOrder(await getOrderById(req.params.id)));
});

/** Applies one owner action as a conditional update; the database trigger re-checks the rules. */
async function transition(id: string, from: OrderStatus, patch: Record<string, unknown>, extra?: (q: any) => any) {
  const current = await getOrderById(id);
  if (current.status !== from) {
    throw new HttpError(409, `This order is ${current.status.replace(/_/g, ' ')}, so that action is not available.`);
  }
  let query = db.from('orders').update(patch).eq('id', id).eq('status', from);
  if (extra) query = extra(query);
  const { data, error } = await query.select('*').maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw new HttpError(409, 'This order changed. Please refresh.');
  const row = data as OrderRow;
  emitOrderUpdated(row);
  return toOwnerOrder(row);
}

ownerRouter.post('/orders/:id/approve', async (req, res) => {
  res.json(await transition(req.params.id, 'pending', { status: 'approved' }));
});

ownerRouter.post('/orders/:id/reject', async (req, res) => {
  const reason = str(req.body?.reason, 500);
  if (!reason) throw new HttpError(400, 'Give the buyer a reason for rejecting the order.');
  res.json(await transition(req.params.id, 'pending', { status: 'rejected', rejection_reason: reason }));
});

ownerRouter.post('/orders/:id/payment-invalid', async (req, res) => {
  const reason = str(req.body?.reason, 500);
  if (!reason) throw new HttpError(400, 'Tell the buyer what is wrong with the payment proof.');
  const current = await getOrderById(req.params.id);
  if (current.payment_status !== 'submitted') throw new HttpError(409, 'There is no payment proof waiting to be checked.');
  res.json(
    await transition(req.params.id, 'approved', { payment_status: 'invalid', payment_invalid_reason: reason }, (q) =>
      q.eq('payment_status', 'submitted'),
    ),
  );
});

ownerRouter.post('/orders/:id/start-production', async (req, res) => {
  const current = await getOrderById(req.params.id);
  if (current.status === 'approved' && current.payment_status !== 'submitted') {
    throw new HttpError(409, 'Production cannot start until the buyer has uploaded payment proof.');
  }
  res.json(await transition(req.params.id, 'approved', { status: 'in_production' }));
});

ownerRouter.post('/orders/:id/ready', async (req, res) => {
  res.json(await transition(req.params.id, 'in_production', { status: 'ready_to_claim' }));
});

ownerRouter.post('/orders/:id/claimed', async (req, res) => {
  res.json(await transition(req.params.id, 'ready_to_claim', { status: 'claimed' }));
});

// ---------------------------------------------------------------------
// Chat
// ---------------------------------------------------------------------
ownerRouter.get('/conversations', async (req, res) => {
  const q = searchText(req.query.q);
  const build = () => {
    let query = db
      .from('conversation_summary')
      .select('*', { count: 'exact' })
      .order('last_message_at', { ascending: false })
      .order('order_id');
    if (req.query.unread === '1') query = query.gt('unread_count', 0);
    if (q) query = query.or(`tracking_number.ilike."*${q}*",customer_name.ilike."*${q}*"`);
    return query;
  };
  const page = pageParam(req.query.page);
  if (page !== null) {
    res.json(await loadPage(build, page, (c) => c));
    return;
  }
  const { data, error } = await build().limit(200);
  if (error) throw dbError(error);
  res.json(data ?? []);
});

ownerRouter.get('/orders/:id/messages', async (req, res) => {
  const order = await getOrderById(req.params.id);
  res.json(await listMessages(order.id, 'owner'));
});

ownerRouter.post('/orders/:id/messages', upload.single('attachment'), async (req, res) => {
  const order = await getOrderById(String(req.params.id));
  const body = str(req.body.body, 2000) || null;
  if (!body && !req.file) throw new HttpError(400, 'Type a message or attach a file.');
  const path = req.file ? await storeFile(BUCKETS.chatFiles, order.id, req.file, true) : null;
  const message = await insertMessage(order.id, 'owner', body, path);
  emitMessage(order, message);
  res.status(201).json(message);
});

// ---------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------
ownerRouter.get('/notifications', async (req, res) => {
  const build = () => {
    const query = db
      .from('notifications')
      .select('id, order_id, type, title, body, is_read, created_at', { count: 'exact' })
      .order('created_at', { ascending: false })
      .order('id');
    return req.query.unread === '1' ? query.eq('is_read', false) : query;
  };
  const page = pageParam(req.query.page);
  if (page !== null) {
    res.json(await loadPage(build, page, (n) => n));
    return;
  }
  const { data, error } = await build().limit(200);
  if (error) throw dbError(error);
  res.json(data ?? []);
});

ownerRouter.patch('/notifications', async (req, res) => {
  let query = db.from('notifications').update({ is_read: true }).eq('is_read', false);
  if (req.body?.all !== true) {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.filter((x: unknown) => typeof x === 'string') : [];
    if (ids.length === 0) throw new HttpError(400, 'Nothing to mark as read.');
    query = query.in('id', ids);
  }
  const { error } = await query;
  if (error) throw dbError(error);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------
// Shop: catalog designs
// ---------------------------------------------------------------------
type DesignRow = { id: string; title: string; category: string | null; scope: DesignScope; image_path: string; is_active: boolean; created_at: string };
const toDesign = ({ image_path, ...d }: DesignRow) => ({ ...d, image_url: publicUrl(BUCKETS.catalog, image_path) });

ownerRouter.get('/designs', async (_req, res) => {
  const { data, error } = await db.from('designs').select('*').order('created_at', { ascending: false });
  if (error) throw dbError(error);
  res.json((data as DesignRow[]).map(toDesign));
});

ownerRouter.post('/designs', upload.single('image'), async (req, res) => {
  const title = str(req.body.title, 120);
  const category = str(req.body.category, 60) || null;
  const scope = str(req.body.scope, 10) as DesignScope;
  if (!title) throw new HttpError(400, 'Give the design a title.');
  if (!SCOPES.includes(scope)) throw new HttpError(400, 'Choose sticker, pin or both.');
  if (!req.file) throw new HttpError(400, 'Add an image of the design.');
  const path = await storeFile(BUCKETS.catalog, 'designs', req.file, false);
  const { data, error } = await db.from('designs').insert({ title, category, scope, image_path: path }).select('*').single();
  if (error) {
    await removeFiles(BUCKETS.catalog, [path]);
    throw dbError(error);
  }
  res.status(201).json(toDesign(data as DesignRow));
});

ownerRouter.patch('/designs/:id', upload.single('image'), async (req, res) => {
  const { data: existing, error: getErr } = await db.from('designs').select('*').eq('id', req.params.id).maybeSingle();
  if (getErr) throw dbError(getErr);
  if (!existing) throw new HttpError(404, 'Design not found.');

  const patch: Record<string, unknown> = {};
  if (req.body.title !== undefined) {
    patch.title = str(req.body.title, 120);
    if (!patch.title) throw new HttpError(400, 'Give the design a title.');
  }
  if (req.body.category !== undefined) patch.category = str(req.body.category, 60) || null;
  if (req.body.scope !== undefined) {
    if (!SCOPES.includes(req.body.scope)) throw new HttpError(400, 'Choose sticker, pin or both.');
    patch.scope = req.body.scope;
  }
  if (req.body.is_active !== undefined) patch.is_active = req.body.is_active === 'true' || req.body.is_active === true;
  if (req.file) patch.image_path = await storeFile(BUCKETS.catalog, 'designs', req.file, false);

  const { data, error } = await db.from('designs').update(patch).eq('id', req.params.id).select('*').single();
  if (error) {
    if (patch.image_path) await removeFiles(BUCKETS.catalog, [patch.image_path as string]);
    throw dbError(error);
  }
  if (patch.image_path) await removeImageIfUnused(existing.image_path);
  res.json(toDesign(data as DesignRow));
});

ownerRouter.delete('/designs/:id', async (req, res) => {
  const { data, error } = await db.from('designs').delete().eq('id', req.params.id).select('image_path').maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw new HttpError(404, 'Design not found.');
  await removeImageIfUnused(data.image_path);
  res.json({ ok: true });
});

/** Old orders keep a copy of the image path, so only delete the file if no order uses it. */
async function removeImageIfUnused(path: string) {
  const { count } = await db.from('order_items').select('id', { count: 'exact', head: true }).eq('design_image_path', path);
  if (!count) await removeFiles(BUCKETS.catalog, [path]);
}

// ---------------------------------------------------------------------
// Shop: prices
// ---------------------------------------------------------------------
function priceValue(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 100000) throw new HttpError(400, 'Enter a valid price.');
  return Math.round(n * 100) / 100;
}
function piecesValue(v: unknown): number {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1 || n > 1000) throw new HttpError(400, 'Pieces must be a whole number from 1 to 1000.');
  return n;
}

ownerRouter.get('/sticker-sets', async (_req, res) => {
  const { data, error } = await db.from('sticker_sets').select('*').order('sort_order');
  if (error) throw dbError(error);
  res.json((data ?? []).map((s) => ({ ...s, price: Number(s.price) })));
});

ownerRouter.patch('/sticker-sets/:id', async (req, res) => {
  const b = req.body ?? {};
  const patch: Record<string, unknown> = {};
  if (b.price !== undefined) patch.price = priceValue(b.price);
  if (b.pieces !== undefined) patch.pieces = piecesValue(b.pieces);
  if (b.size_label !== undefined) patch.size_label = str(b.size_label, 40) || (() => { throw new HttpError(400, 'Enter a size.'); })();
  if (b.common_use !== undefined) patch.common_use = str(b.common_use, 120) || null;
  if (b.is_active !== undefined) patch.is_active = !!b.is_active;
  const { data, error } = await db.from('sticker_sets').update(patch).eq('id', req.params.id).select('*').single();
  if (error) throw dbError(error);
  res.json({ ...data, price: Number(data.price) });
});

ownerRouter.get('/pin-options', async (_req, res) => {
  const { data, error } = await db.from('pin_options').select('*').order('sort_order');
  if (error) throw dbError(error);
  res.json((data ?? []).map((p) => ({ ...p, price: Number(p.price) })));
});

ownerRouter.patch('/pin-options/:id', async (req, res) => {
  const b = req.body ?? {};
  const patch: Record<string, unknown> = {};
  if (b.price !== undefined) patch.price = priceValue(b.price);
  if (b.pieces !== undefined) patch.pieces = piecesValue(b.pieces);
  if (b.name !== undefined) patch.name = str(b.name, 60) || (() => { throw new HttpError(400, 'Enter a name.'); })();
  if (b.size_label !== undefined) patch.size_label = str(b.size_label, 40) || (() => { throw new HttpError(400, 'Enter a size.'); })();
  if (b.is_active !== undefined) patch.is_active = !!b.is_active;
  const { data, error } = await db.from('pin_options').update(patch).eq('id', req.params.id).select('*').single();
  if (error) throw dbError(error);
  res.json({ ...data, price: Number(data.price) });
});

// ---------------------------------------------------------------------
// Settings: payment QR, account details, private code
// ---------------------------------------------------------------------
async function loadSettings() {
  const { data, error } = await db.from('owner_settings').select('*').eq('id', 1).single();
  if (error) throw dbError(error);
  return data;
}

async function settingsResponse(s: Awaited<ReturnType<typeof loadSettings>>) {
  return {
    payment_qr_url: await signedUrl(BUCKETS.ownerAssets, s.payment_qr_path),
    payment_method: s.payment_method,
    account_name: s.account_name,
    account_number: s.account_number,
    contact_email: s.contact_email,
    contact_phone: s.contact_phone,
  };
}

ownerRouter.get('/settings', async (_req, res) => {
  res.json(await settingsResponse(await loadSettings()));
});

ownerRouter.put('/settings', upload.single('payment_qr'), async (req, res) => {
  const b = req.body ?? {};
  const current = await loadSettings();
  const patch: Record<string, unknown> = {};

  for (const key of ['payment_method', 'account_name', 'account_number'] as const) {
    if (b[key] !== undefined) patch[key] = str(b[key], 120) || null;
  }
  if (b.contact_email !== undefined) {
    const email = str(b.contact_email, 200);
    if (email && !EMAIL_RE.test(email)) throw new HttpError(400, 'Enter a valid contact email.');
    patch.contact_email = email || null;
  }
  if (b.contact_phone !== undefined) {
    const raw = str(b.contact_phone, 30);
    const phone = raw ? normalizePhone(raw) : null;
    if (raw && !phone) throw new HttpError(400, 'Enter a PH mobile number like 09XX XXX XXXX.');
    patch.contact_phone = phone;
  }

  let newToken: { token: string; expiresAt: string } | undefined;
  if (b.new_code !== undefined && b.new_code !== '') {
    const newCode = String(b.new_code);
    if (!(await bcrypt.compare(String(b.current_code ?? ''), current.code_hash))) {
      throw new HttpError(400, 'The current code is not correct.');
    }
    if (newCode.length < 8) throw new HttpError(400, 'The new code must be at least 8 characters.');
    if (/^MC-?[A-Z2-9]{4}-?[A-Z2-9]{4}$/i.test(newCode)) throw new HttpError(400, 'The code must not look like a tracking number.');
    patch.code_hash = await bcrypt.hash(newCode, 10);
    // Logs out every device; this device gets a fresh token below.
    patch.session_version = current.session_version + 1;
    newToken = createOwnerToken(current.session_version + 1);
  }

  if (req.file) patch.payment_qr_path = await storeFile(BUCKETS.ownerAssets, 'payment-qr', req.file, false);

  const { data, error } = await db.from('owner_settings').update(patch).eq('id', 1).select('*').single();
  if (error) {
    if (patch.payment_qr_path) await removeFiles(BUCKETS.ownerAssets, [patch.payment_qr_path as string]);
    throw dbError(error);
  }
  if (patch.payment_qr_path && current.payment_qr_path) await removeFiles(BUCKETS.ownerAssets, [current.payment_qr_path]);
  res.json({ ...(await settingsResponse(data)), ...(newToken ?? {}) });
});

// ---------------------------------------------------------------------
// Mobile push tokens
// ---------------------------------------------------------------------
ownerRouter.post('/devices', async (req, res) => {
  const token = str(req.body?.push_token, 300);
  const platform = str(req.body?.platform, 10);
  if (!token) throw new HttpError(400, 'push_token is required.');
  if (!['android', 'ios', 'web'].includes(platform)) throw new HttpError(400, 'platform must be android, ios or web.');
  const { error } = await db
    .from('owner_devices')
    .upsert({ push_token: token, platform, last_seen_at: new Date().toISOString() }, { onConflict: 'push_token' });
  if (error) throw dbError(error);
  res.json({ ok: true });
});
