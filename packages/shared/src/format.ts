import type { NotificationType, OrderStatus, PaymentStatus } from './types';

/** The five stages a successful order walks through, in order. */
export const STAGES: OrderStatus[] = ['pending', 'approved', 'in_production', 'ready_to_claim', 'claimed'];

export const ALL_STATUSES: OrderStatus[] = [...STAGES, 'rejected'];

export const STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'Pending',
  approved: 'Approved',
  in_production: 'In production',
  ready_to_claim: 'Ready to claim',
  claimed: 'Claimed',
  rejected: 'Rejected',
};

export const STATUS_DESCRIPTIONS: Record<OrderStatus, string> = {
  pending: 'Waiting for the owner to accept your order.',
  approved: 'Your order was accepted. Pay using the QR code below, then upload your proof of payment.',
  in_production: 'Payment verified. Your order is being made.',
  ready_to_claim: 'Your order is ready! Chat with the owner to arrange pickup or delivery.',
  claimed: 'Thank you for buying from Ms. Craftiful!',
  rejected: 'The owner could not accept this order.',
};

export const STATUS_COLORS: Record<OrderStatus, string> = {
  pending: '#924C10',
  approved: '#5B24A3',
  in_production: '#C2367F',
  ready_to_claim: '#2F7D4F',
  claimed: '#2F7D4F',
  rejected: '#B4233F',
};

export const PAYMENT_LABELS: Record<PaymentStatus, string> = {
  unpaid: 'Not paid yet',
  submitted: 'Proof submitted — waiting for owner',
  invalid: 'Proof marked invalid — please upload again',
  verified: 'Payment verified',
};

export const NOTIFICATION_LABELS: Record<NotificationType, string> = {
  new_order: 'New order',
  payment_proof: 'Payment proof',
  new_message: 'New message',
};

const php = new Intl.NumberFormat('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatPHP(amount: number | string): string {
  return 'PHP ' + php.format(Number(amount));
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-PH', {
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
  });
}

export const TRACKING_RE = /^MC-[A-Z2-9]{4}-[A-Z2-9]{4}$/;

/** Uppercases and inserts dashes, so "mc7k4p92qx" becomes "MC-7K4P-92QX". */
export function normalizeTracking(input: string): string {
  const raw = input.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (raw.startsWith('MC') && raw.length === 10) {
    return `MC-${raw.slice(2, 6)}-${raw.slice(6)}`;
  }
  return input.trim().toUpperCase();
}

/** PH mobile number: 09XX XXX XXXX (spaces/dashes allowed). Returns 11 digits or null. */
export function normalizePhone(input: string): string | null {
  let digits = input.replace(/[^0-9+]/g, '');
  if (digits.startsWith('+63')) digits = '0' + digits.slice(3);
  else if (digits.startsWith('63') && digits.length === 12) digits = '0' + digits.slice(2);
  return /^09\d{9}$/.test(digits) ? digits : null;
}

export function formatPhone(digits: string): string {
  return digits.length === 11 ? `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}` : digits;
}

export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Order date filter. Dates are YYYY-MM-DD days in the Philippines, both included; empty means no limit. */
export interface DateRange {
  from: string;
  to: string;
}
export type DatePreset = '' | 'today' | 'week' | 'month' | 'custom';

export const DATE_PRESETS: [DatePreset, string][] = [
  ['', 'Any date'],
  ['today', 'Today'],
  ['week', 'Last 7 days'],
  ['month', 'This month'],
  ['custom', 'Pick dates'],
];

/** The day in the Philippines (UTC+8, no daylight saving), `daysAgo` days before `now`. */
export function manilaDay(daysAgo = 0, now = Date.now()): string {
  return new Date(now + 8 * 3600_000 - daysAgo * 86_400_000).toISOString().slice(0, 10);
}

export function presetRange(preset: DatePreset, custom: DateRange, now = Date.now()): DateRange {
  const today = manilaDay(0, now);
  if (preset === 'today') return { from: today, to: today };
  if (preset === 'week') return { from: manilaDay(6, now), to: today };
  if (preset === 'month') return { from: `${today.slice(0, 8)}01`, to: today };
  return preset === 'custom' ? custom : { from: '', to: '' };
}

/** Rows per page in the owner's orders, notifications and messages. */
export const PAGE_SIZE = 20;

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const DESIGN_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
export const IMAGE_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
