import type { BuyerOrder, Message, OrderItem, OwnerOrder, StatusHistoryEntry } from '@craftiful/shared';
import { db, BUCKETS } from './supabase.ts';
import { dbError, HttpError } from './errors.ts';
import { publicUrl, signedUrl, signedUrls } from './files.ts';

export type OrderRow = {
  id: string;
  tracking_number: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  status: OwnerOrder['status'];
  payment_status: OwnerOrder['payment_status'];
  payment_ref_no: string | null;
  payment_proof_path: string | null;
  payment_invalid_reason: string | null;
  payment_submitted_at: string | null;
  rejection_reason: string | null;
  total: number;
  created_at: string;
  approved_at: string | null;
  in_production_at: string | null;
  ready_at: string | null;
  claimed_at: string | null;
  rejected_at: string | null;
};

type ItemRow = {
  id: string;
  product: OrderItem['product'];
  design_id: string | null;
  design_title: string | null;
  design_image_path: string | null;
  uploaded_design_path: string | null;
  option_label: string;
  unit_price: number;
  quantity: number;
  line_total: number;
  note: string | null;
};

type MessageRow = {
  id: string;
  sender: Message['sender'];
  body: string | null;
  attachment_path: string | null;
  read_at: string | null;
  created_at: string;
};

export async function getOrderByTracking(tracking: string): Promise<OrderRow> {
  const { data, error } = await db.from('orders').select('*').eq('tracking_number', tracking).maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw new HttpError(404, 'No order found with that tracking number.');
  return data as OrderRow;
}

export async function getOrderById(id: string): Promise<OrderRow> {
  const { data, error } = await db.from('orders').select('*').eq('id', id).maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw new HttpError(404, 'Order not found.');
  return data as OrderRow;
}

async function loadItems(orderId: string): Promise<OrderItem[]> {
  const { data, error } = await db
    .from('order_items')
    .select('id, product, design_id, design_title, design_image_path, uploaded_design_path, option_label, unit_price, quantity, line_total, note')
    .eq('order_id', orderId)
    .order('created_at');
  if (error) throw dbError(error);
  const rows = (data ?? []) as ItemRow[];
  const signed = await signedUrls(BUCKETS.buyerDesigns, rows.map((r) => r.uploaded_design_path));
  return rows.map((r) => ({
    id: r.id,
    product: r.product,
    design_id: r.design_id,
    design_title: r.design_title,
    design_url: r.uploaded_design_path
      ? signed.get(r.uploaded_design_path) ?? null
      : r.design_image_path
        ? publicUrl(BUCKETS.catalog, r.design_image_path)
        : null,
    is_uploaded_design: !!r.uploaded_design_path,
    option_label: r.option_label,
    unit_price: Number(r.unit_price),
    quantity: r.quantity,
    line_total: Number(r.line_total),
    note: r.note,
  }));
}

async function loadHistory(orderId: string): Promise<StatusHistoryEntry[]> {
  const { data, error } = await db
    .from('order_status_history')
    .select('from_status, to_status, changed_by, note, created_at')
    .eq('order_id', orderId)
    .order('id');
  if (error) throw dbError(error);
  return (data ?? []) as StatusHistoryEntry[];
}

export async function toBuyerOrder(o: OrderRow): Promise<BuyerOrder> {
  const [items, history] = await Promise.all([loadItems(o.id), loadHistory(o.id)]);
  let payment: BuyerOrder['payment'] = null;
  if (o.status === 'approved') {
    const { data: s } = await db
      .from('owner_settings')
      .select('payment_qr_path, payment_method, account_name, account_number')
      .eq('id', 1)
      .single();
    payment = {
      qr_url: await signedUrl(BUCKETS.ownerAssets, s?.payment_qr_path),
      method: s?.payment_method ?? null,
      account_name: s?.account_name ?? null,
      account_number: s?.account_number ?? null,
    };
  }
  return {
    tracking_number: o.tracking_number,
    customer_name: o.customer_name,
    status: o.status,
    payment_status: o.payment_status,
    payment_ref_no: o.payment_ref_no,
    payment_invalid_reason: o.payment_invalid_reason,
    rejection_reason: o.rejection_reason,
    total: Number(o.total),
    created_at: o.created_at,
    items,
    history,
    payment,
  };
}

export async function toOwnerOrder(o: OrderRow): Promise<OwnerOrder> {
  const [items, history, proofUrl] = await Promise.all([
    loadItems(o.id),
    loadHistory(o.id),
    signedUrl(BUCKETS.paymentProofs, o.payment_proof_path),
  ]);
  return {
    id: o.id,
    tracking_number: o.tracking_number,
    customer_name: o.customer_name,
    customer_email: o.customer_email,
    customer_phone: o.customer_phone,
    status: o.status,
    payment_status: o.payment_status,
    payment_ref_no: o.payment_ref_no,
    payment_proof_url: proofUrl,
    payment_invalid_reason: o.payment_invalid_reason,
    payment_submitted_at: o.payment_submitted_at,
    rejection_reason: o.rejection_reason,
    total: Number(o.total),
    created_at: o.created_at,
    approved_at: o.approved_at,
    in_production_at: o.in_production_at,
    ready_at: o.ready_at,
    claimed_at: o.claimed_at,
    rejected_at: o.rejected_at,
    item_count: items.length,
    items,
    history,
  };
}

export async function toMessages(rows: MessageRow[]): Promise<Message[]> {
  const signed = await signedUrls(BUCKETS.chatFiles, rows.map((r) => r.attachment_path));
  return rows.map((r) => ({
    id: r.id,
    sender: r.sender,
    body: r.body,
    attachment_url: r.attachment_path ? signed.get(r.attachment_path) ?? null : null,
    read_at: r.read_at,
    created_at: r.created_at,
  }));
}

/** Lists a conversation and marks the other side's messages as read. */
export async function listMessages(orderId: string, reader: 'buyer' | 'owner'): Promise<Message[]> {
  const other = reader === 'buyer' ? 'owner' : 'buyer';
  const { error: readErr } = await db
    .from('messages')
    .update({ read_at: new Date().toISOString() })
    .eq('order_id', orderId)
    .eq('sender', other)
    .is('read_at', null);
  if (readErr) throw dbError(readErr);
  const { data, error } = await db
    .from('messages')
    .select('id, sender, body, attachment_path, read_at, created_at')
    .eq('order_id', orderId)
    .order('created_at');
  if (error) throw dbError(error);
  return toMessages((data ?? []) as MessageRow[]);
}

export async function insertMessage(orderId: string, sender: 'buyer' | 'owner', body: string | null, attachmentPath: string | null) {
  const { data, error } = await db
    .from('messages')
    .insert({ order_id: orderId, sender, body, attachment_path: attachmentPath })
    .select('id, sender, body, attachment_path, read_at, created_at')
    .single();
  if (error) throw dbError(error);
  return (await toMessages([data as MessageRow]))[0];
}
