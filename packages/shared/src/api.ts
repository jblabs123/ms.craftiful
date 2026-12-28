import type {
  AccessResult, BuyerOrder, CartItemInput, Conversation, CreateOrderResult, Design,
  Message, Notification, OrderStatus, OwnerOrder, OwnerOrderListItem, OwnerSettings,
  OwnerSummary, Paged, PinOption, Product, StickerSet, DesignScope,
} from './types';

/** A file to upload: a browser Blob/File, or a React Native {uri, name, type} object. */
export type UploadFile = Blob | { uri: string; name: string; type: string };

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export interface ApiClientOptions {
  baseUrl: string;
  /** Returns the owner token (or null) for owner routes. */
  getToken?: () => string | null | Promise<string | null>;
  /** Called when an owner route answers 401 (token expired or code changed). */
  onUnauthorized?: () => void;
}

function appendFile(form: FormData, field: string, file: UploadFile, fallbackName: string) {
  if (typeof Blob !== 'undefined' && file instanceof Blob) {
    const name = (file as File).name || fallbackName;
    form.append(field, file, name);
  } else {
    // React Native's FormData accepts {uri, name, type}.
    form.append(field, file as unknown as Blob);
  }
}

export class ApiClient {
  constructor(private opts: ApiClientOptions) {}

  private async request<T>(method: string, path: string, body?: unknown, owner = false): Promise<T> {
    const headers: Record<string, string> = {};
    if (owner) {
      const token = await this.opts.getToken?.();
      if (token) headers.Authorization = `Bearer ${token}`;
    }
    let payload: BodyInit | undefined;
    if (body instanceof FormData) {
      payload = body;
    } else if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    const res = await fetch(this.opts.baseUrl.replace(/\/$/, '') + path, { method, headers, body: payload });
    const text = await res.text();
    let data: any = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        // An HTML page instead of JSON: e.g. a hosting security checkpoint, a proxy error page,
        // or a wrong API address. Show something readable instead of a JSON parse error.
        throw new ApiError(
          res.status,
          res.status === 413
            ? 'Your design files are too big to send together. Please split them into smaller orders.'
            : res.status === 403 || res.status === 429
            ? 'The server is blocking this request (security check). Please try again in a moment.'
            : `The server sent an unexpected response (${res.status}). Please try again later.`,
        );
      }
    }
    if (!res.ok) {
      if (res.status === 401 && owner) this.opts.onUnauthorized?.();
      throw new ApiError(res.status, data?.error ?? `Request failed (${res.status})`);
    }
    return data as T;
  }

  // ---------- Public (buyer) ----------
  catalogDesigns(product: Product) {
    return this.request<Design[]>('GET', `/api/catalog/designs?product=${product}`);
  }
  stickerSets() {
    return this.request<StickerSet[]>('GET', '/api/catalog/sticker-sets');
  }
  pinOptions() {
    return this.request<PinOption[]>('GET', '/api/catalog/pin-options');
  }
  access(code: string) {
    return this.request<AccessResult>('POST', '/api/access', { code });
  }
  createOrder(
    customer: { name: string; email: string; phone: string },
    items: CartItemInput[],
    uploads: UploadFile[],
  ) {
    const form = new FormData();
    form.append('customer', JSON.stringify(customer));
    form.append('items', JSON.stringify(items));
    uploads.forEach((f, i) => appendFile(form, 'designs', f, `design-${i}`));
    return this.request<CreateOrderResult>('POST', '/api/orders', form);
  }
  getOrder(tracking: string) {
    return this.request<BuyerOrder>('GET', `/api/orders/${encodeURIComponent(tracking)}`);
  }
  submitPayment(tracking: string, proof: UploadFile, referenceNo: string) {
    const form = new FormData();
    form.append('reference_no', referenceNo);
    appendFile(form, 'proof', proof, 'payment-proof');
    return this.request<BuyerOrder>('POST', `/api/orders/${encodeURIComponent(tracking)}/payment`, form);
  }
  buyerMessages(tracking: string) {
    return this.request<Message[]>('GET', `/api/orders/${encodeURIComponent(tracking)}/messages`);
  }
  sendBuyerMessage(tracking: string, body: string, attachment?: UploadFile | null) {
    const form = new FormData();
    if (body) form.append('body', body);
    if (attachment) appendFile(form, 'attachment', attachment, 'attachment');
    return this.request<Message>('POST', `/api/orders/${encodeURIComponent(tracking)}/messages`, form);
  }

  // ---------- Owner ----------
  ownerSummary() {
    return this.request<OwnerSummary>('GET', '/api/owner/summary', undefined, true);
  }
  ownerOrders(params: { status?: OrderStatus | ''; q?: string; from?: string; to?: string; page: number }) {
    const qs = new URLSearchParams({ page: String(params.page) });
    if (params.status) qs.set('status', params.status);
    if (params.q) qs.set('q', params.q);
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
    return this.request<Paged<OwnerOrderListItem>>('GET', `/api/owner/orders?${qs}`, undefined, true);
  }
  ownerOrder(id: string) {
    return this.request<OwnerOrder>('GET', `/api/owner/orders/${id}`, undefined, true);
  }
  approve(id: string) {
    return this.request<OwnerOrder>('POST', `/api/owner/orders/${id}/approve`, {}, true);
  }
  reject(id: string, reason: string) {
    return this.request<OwnerOrder>('POST', `/api/owner/orders/${id}/reject`, { reason }, true);
  }
  paymentInvalid(id: string, reason: string) {
    return this.request<OwnerOrder>('POST', `/api/owner/orders/${id}/payment-invalid`, { reason }, true);
  }
  startProduction(id: string) {
    return this.request<OwnerOrder>('POST', `/api/owner/orders/${id}/start-production`, {}, true);
  }
  markReady(id: string) {
    return this.request<OwnerOrder>('POST', `/api/owner/orders/${id}/ready`, {}, true);
  }
  markClaimed(id: string) {
    return this.request<OwnerOrder>('POST', `/api/owner/orders/${id}/claimed`, {}, true);
  }

  ownerDesigns() {
    return this.request<Design[]>('GET', '/api/owner/designs', undefined, true);
  }
  createDesign(input: { title: string; category?: string; scope: DesignScope }, image: UploadFile) {
    const form = new FormData();
    form.append('title', input.title);
    if (input.category) form.append('category', input.category);
    form.append('scope', input.scope);
    appendFile(form, 'image', image, 'design');
    return this.request<Design>('POST', '/api/owner/designs', form, true);
  }
  updateDesign(id: string, patch: Partial<{ title: string; category: string | null; scope: DesignScope; is_active: boolean }>, image?: UploadFile | null) {
    const form = new FormData();
    Object.entries(patch).forEach(([k, v]) => form.append(k, v === null ? '' : String(v)));
    if (image) appendFile(form, 'image', image, 'design');
    return this.request<Design>('PATCH', `/api/owner/designs/${id}`, form, true);
  }
  deleteDesign(id: string) {
    return this.request<{ ok: true }>('DELETE', `/api/owner/designs/${id}`, undefined, true);
  }
  ownerStickerSets() {
    return this.request<StickerSet[]>('GET', '/api/owner/sticker-sets', undefined, true);
  }
  ownerPinOptions() {
    return this.request<PinOption[]>('GET', '/api/owner/pin-options', undefined, true);
  }
  updateStickerSet(id: string, patch: Partial<Pick<StickerSet, 'size_label' | 'pieces' | 'common_use' | 'price' | 'is_active'>>) {
    return this.request<StickerSet>('PATCH', `/api/owner/sticker-sets/${id}`, patch, true);
  }
  updatePinOption(id: string, patch: Partial<Pick<PinOption, 'name' | 'size_label' | 'pieces' | 'price' | 'is_active'>>) {
    return this.request<PinOption>('PATCH', `/api/owner/pin-options/${id}`, patch, true);
  }
  ownerSettings() {
    return this.request<OwnerSettings>('GET', '/api/owner/settings', undefined, true);
  }
  updateOwnerSettings(
    patch: Partial<Omit<OwnerSettings, 'payment_qr_url'>> & { current_code?: string; new_code?: string },
    qr?: UploadFile | null,
  ) {
    const form = new FormData();
    Object.entries(patch).forEach(([k, v]) => v !== undefined && form.append(k, v ?? ''));
    if (qr) appendFile(form, 'payment_qr', qr, 'payment-qr');
    return this.request<OwnerSettings & { token?: string }>('PUT', '/api/owner/settings', form, true);
  }
  notifications({ page, unread }: { page: number; unread?: boolean }) {
    return this.request<Paged<Notification>>('GET', `/api/owner/notifications?page=${page}${unread ? '&unread=1' : ''}`, undefined, true);
  }
  markNotificationsRead(ids: string[] | 'all') {
    return this.request<{ ok: true }>('PATCH', '/api/owner/notifications', ids === 'all' ? { all: true } : { ids }, true);
  }
  conversations({ page, unread, q }: { page: number; unread?: boolean; q?: string }) {
    const qs = new URLSearchParams({ page: String(page) });
    if (unread) qs.set('unread', '1');
    if (q) qs.set('q', q);
    return this.request<Paged<Conversation>>('GET', `/api/owner/conversations?${qs}`, undefined, true);
  }
  ownerMessages(orderId: string) {
    return this.request<Message[]>('GET', `/api/owner/orders/${orderId}/messages`, undefined, true);
  }
  sendOwnerMessage(orderId: string, body: string, attachment?: UploadFile | null) {
    const form = new FormData();
    if (body) form.append('body', body);
    if (attachment) appendFile(form, 'attachment', attachment, 'attachment');
    return this.request<Message>('POST', `/api/owner/orders/${orderId}/messages`, form, true);
  }
  registerDevice(pushToken: string, platform: 'android' | 'ios' | 'web') {
    return this.request<{ ok: true }>('POST', '/api/owner/devices', { push_token: pushToken, platform }, true);
  }
}
