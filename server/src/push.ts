import { db } from './supabase.ts';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

interface PushMessage {
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

/**
 * Sends a push notification to every registered owner phone through Expo's push service
 * (which delivers through Firebase Cloud Messaging on Android).
 * Tokens Expo reports as no longer registered are removed.
 */
export async function sendPush(msg: PushMessage) {
  const { data: devices, error } = await db.from('owner_devices').select('push_token');
  if (error || !devices?.length) return;

  const messages = devices.map((d) => ({
    to: d.push_token,
    title: msg.title,
    body: msg.body,
    data: msg.data,
    sound: 'default',
    channelId: 'orders',
    priority: 'high',
  }));

  const res = await fetch(EXPO_PUSH_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(messages),
  });
  if (!res.ok) {
    console.error('Expo push error', res.status, await res.text());
    return;
  }
  const result = (await res.json()) as { data?: { status: string; details?: { error?: string } }[] };
  const dead = (result.data ?? [])
    .map((ticket, i) => (ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered' ? devices[i].push_token : null))
    .filter((t): t is string => !!t);
  if (dead.length) await db.from('owner_devices').delete().in('push_token', dead);
}
