import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { TRACKING_RE, normalizeTracking } from '@craftiful/shared';
import type { ClientEvents, Message, Notification, OrderStatus, PaymentStatus, ServerEvents } from '@craftiful/shared';
import { verifyOwnerToken } from './auth.ts';
import { db } from './supabase.ts';
import { env } from './env.ts';
import { sendPush } from './push.ts';

let io: Server<ClientEvents, ServerEvents> | null = null;

const OWNER_ROOM = 'owner';
const orderRoom = (tracking: string) => `order:${tracking}`;

export function initRealtime(server: HttpServer) {
  io = new Server<ClientEvents, ServerEvents>(server, {
    cors: { origin: env.corsOrigins },
  });

  io.on('connection', (socket) => {
    socket.on('join:order', async (input, ack) => {
      const tracking = normalizeTracking(String(input ?? ''));
      if (!TRACKING_RE.test(tracking)) return ack?.(false);
      const { data } = await db.from('orders').select('id').eq('tracking_number', tracking).maybeSingle();
      if (data) await socket.join(orderRoom(tracking));
      ack?.(!!data);
    });

    socket.on('join:owner', async (token, ack) => {
      const ok = await verifyOwnerToken(String(token ?? '')).catch(() => false);
      if (ok) await socket.join(OWNER_ROOM);
      ack?.(ok);
    });
  });
}

export function emitOrderUpdated(order: { id: string; tracking_number: string; status: OrderStatus; payment_status: PaymentStatus }) {
  const payload = { order_id: order.id, tracking_number: order.tracking_number, status: order.status, payment_status: order.payment_status };
  io?.to(orderRoom(order.tracking_number)).to(OWNER_ROOM).emit('order:updated', payload);
}

export function emitMessage(order: { id: string; tracking_number: string }, message: Message) {
  io?.to(orderRoom(order.tracking_number)).to(OWNER_ROOM).emit('message:new', {
    order_id: order.id, tracking_number: order.tracking_number, message,
  });
}

/**
 * Notifications are written by database triggers. After an action that creates one,
 * fetch the newest of that type for the order, push it to the owner's sockets and phone.
 */
export async function announceNotification(orderId: string, type: Notification['type']) {
  const { data } = await db
    .from('notifications')
    .select('id, order_id, type, title, body, is_read, created_at')
    .eq('order_id', orderId)
    .eq('type', type)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return;
  io?.to(OWNER_ROOM).emit('notification:new', data as Notification);
  sendPush({ title: data.title, body: data.body ?? '', data: { orderId, notificationId: data.id, type } }).catch((err) =>
    console.error('Push failed', err),
  );
}
