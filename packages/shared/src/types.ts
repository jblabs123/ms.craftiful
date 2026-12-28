export type OrderStatus =
  | 'pending'
  | 'approved'
  | 'in_production'
  | 'ready_to_claim'
  | 'claimed'
  | 'rejected';

export type PaymentStatus = 'unpaid' | 'submitted' | 'invalid' | 'verified';
export type Product = 'sticker' | 'pin';
export type DesignScope = 'sticker' | 'pin' | 'both';
export type MessageSender = 'buyer' | 'owner';
export type NotificationType = 'new_order' | 'payment_proof' | 'new_message';

export interface StickerSet {
  id: string;
  code: string;
  size_label: string;
  pieces: number;
  common_use: string | null;
  price: number;
  is_active: boolean;
  sort_order: number;
}

export interface PinOption {
  id: string;
  name: string;
  size_label: string;
  pieces: number;
  price: number;
  is_active: boolean;
  sort_order: number;
}

export interface Design {
  id: string;
  title: string;
  category: string | null;
  scope: DesignScope;
  image_url: string;
  is_active: boolean;
  created_at: string;
}

export interface OrderItem {
  id: string;
  product: Product;
  design_id: string | null;
  design_title: string | null;
  /** Catalog image (public) or signed link to the buyer's upload. */
  design_url: string | null;
  is_uploaded_design: boolean;
  option_label: string;
  unit_price: number;
  quantity: number;
  line_total: number;
  note: string | null;
}

export interface StatusHistoryEntry {
  from_status: OrderStatus | null;
  to_status: OrderStatus;
  changed_by: 'buyer' | 'owner' | 'system';
  note: string | null;
  created_at: string;
}

export interface PaymentInfo {
  qr_url: string | null;
  method: string | null;
  account_name: string | null;
  account_number: string | null;
}

/** What a buyer sees on the order status page. */
export interface BuyerOrder {
  tracking_number: string;
  customer_name: string;
  status: OrderStatus;
  payment_status: PaymentStatus;
  payment_ref_no: string | null;
  payment_invalid_reason: string | null;
  rejection_reason: string | null;
  total: number;
  created_at: string;
  items: OrderItem[];
  history: StatusHistoryEntry[];
  /** Only present while the order is approved. */
  payment: PaymentInfo | null;
}

export interface OwnerOrderListItem {
  id: string;
  tracking_number: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  status: OrderStatus;
  payment_status: PaymentStatus;
  total: number;
  created_at: string;
  item_count: number;
}

export interface OwnerOrder extends OwnerOrderListItem {
  payment_ref_no: string | null;
  payment_proof_url: string | null;
  payment_invalid_reason: string | null;
  payment_submitted_at: string | null;
  rejection_reason: string | null;
  approved_at: string | null;
  in_production_at: string | null;
  ready_at: string | null;
  claimed_at: string | null;
  rejected_at: string | null;
  items: OrderItem[];
  history: StatusHistoryEntry[];
}

export interface Message {
  id: string;
  sender: MessageSender;
  body: string | null;
  attachment_url: string | null;
  read_at: string | null;
  created_at: string;
}

export interface Notification {
  id: string;
  order_id: string | null;
  type: NotificationType;
  title: string;
  body: string | null;
  is_read: boolean;
  created_at: string;
}

export interface Conversation {
  order_id: string;
  tracking_number: string;
  customer_name: string;
  status: OrderStatus;
  last_body: string | null;
  last_sender: MessageSender;
  last_message_at: string;
  unread_count: number;
}

/** One page of an owner list. */
export interface Paged<T> {
  items: T[];
  /** Rows on all pages together. */
  total: number;
  page: number;
  page_size: number;
}

export interface OwnerSummary {
  counts: Record<OrderStatus, number>;
  today_new_orders: number;
  waiting_on_owner: number;
  unread_notifications: number;
  unread_messages: number;
}

export interface OwnerSettings {
  payment_qr_url: string | null;
  payment_method: string | null;
  account_name: string | null;
  account_number: string | null;
  contact_email: string | null;
  contact_phone: string | null;
}

export type AccessResult =
  | { kind: 'order'; trackingNumber: string }
  | { kind: 'owner'; token: string; expiresAt: string };

/** One cart line as sent to POST /api/orders (prices are never sent). */
export interface CartItemInput {
  product: Product;
  design_id?: string | null;
  /** Index into the uploaded `designs` files of the multipart request. */
  upload_index?: number | null;
  sticker_set_id?: string | null;
  pin_option_id?: string | null;
  quantity: number;
  note?: string | null;
}

export interface CreateOrderResult {
  trackingNumber: string;
  total: number;
}

/** Socket.IO events from server to clients. */
export interface ServerEvents {
  'order:updated': (payload: { tracking_number: string; order_id: string; status: OrderStatus; payment_status: PaymentStatus }) => void;
  'message:new': (payload: { tracking_number: string; order_id: string; message: Message }) => void;
  'notification:new': (payload: Notification) => void;
}

export interface ClientEvents {
  'join:order': (trackingNumber: string, ack?: (ok: boolean) => void) => void;
  'join:owner': (token: string, ack?: (ok: boolean) => void) => void;
}
