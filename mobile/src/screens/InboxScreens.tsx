import { useCallback, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { CompositeScreenProps } from '@react-navigation/native';
import { NOTIFICATION_LABELS, STATUS_LABELS, formatDateTime } from '@craftiful/shared';
import type { Conversation, Notification } from '@craftiful/shared';
import type { RootStackParams, TabParams } from '../App';
import { api, errorMessage } from '../api';
import { useLiveLoad, useOwner } from '../owner';
import { Button, Card, CountBadge, ErrorText, Loading, colors, s } from '../ui';

type Props<T extends keyof TabParams> = CompositeScreenProps<BottomTabScreenProps<TabParams, T>, NativeStackScreenProps<RootStackParams>>;

export function NotificationsScreen({ navigation }: Props<'Notifications'>) {
  const { refreshSummary } = useOwner();
  const [items, setItems] = useState<Notification[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api.notifications().then(setItems).catch((e) => setError(errorMessage(e)));
  }, []);
  useLiveLoad(['notification:new'], load);

  const open = async (n: Notification) => {
    if (!n.is_read) {
      setItems((prev) => prev?.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)) ?? null);
      await api.markNotificationsRead([n.id]).catch(() => {});
      refreshSummary();
    }
    if (n.order_id) navigation.navigate('Order', { id: n.order_id });
  };

  if (!items) return error ? <ErrorText>{error}</ErrorText> : <Loading />;

  return (
    <FlatList
      style={s.screen}
      data={items}
      keyExtractor={(n) => n.id}
      contentContainerStyle={{ padding: 12, gap: 8 }}
      ListHeaderComponent={
        items.some((n) => !n.is_read) ? (
          <Button
            title="Mark all as read"
            kind="ghost"
            small
            onPress={async () => {
              await api.markNotificationsRead('all');
              refreshSummary();
              load();
            }}
          />
        ) : undefined
      }
      ListEmptyComponent={<Text style={[s.muted, { textAlign: 'center', marginTop: 24 }]}>No notifications yet.</Text>}
      renderItem={({ item: n }) => (
        <Pressable onPress={() => open(n)}>
          <Card style={!n.is_read ? { borderLeftWidth: 4, borderLeftColor: colors.berry } : undefined}>
            <View style={s.between}>
              <Text style={{ color: colors.berry, fontWeight: '700', fontSize: 12 }}>{NOTIFICATION_LABELS[n.type]}</Text>
              <Text style={s.muted}>{formatDateTime(n.created_at)}</Text>
            </View>
            <Text style={[s.text, { fontWeight: n.is_read ? '500' : '800' }]}>{n.title}</Text>
            {n.body && <Text style={s.muted}>{n.body}</Text>}
          </Card>
        </Pressable>
      )}
    />
  );
}

export function MessagesScreen({ navigation }: Props<'Messages'>) {
  const [items, setItems] = useState<Conversation[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api.conversations().then(setItems).catch((e) => setError(errorMessage(e)));
  }, []);
  useLiveLoad(['message:new'], load);

  if (!items) return error ? <ErrorText>{error}</ErrorText> : <Loading />;

  return (
    <FlatList
      style={s.screen}
      data={items}
      keyExtractor={(c) => c.order_id}
      contentContainerStyle={{ padding: 12, gap: 8 }}
      ListEmptyComponent={
        <Text style={[s.muted, { textAlign: 'center', marginTop: 24 }]}>No conversations yet. Buyers can message you from their order page.</Text>
      }
      renderItem={({ item: c }) => (
        <Pressable onPress={() => navigation.navigate('Order', { id: c.order_id })}>
          <Card>
            <View style={s.between}>
              <Text style={[s.text, { fontWeight: c.unread_count ? '800' : '600', flex: 1 }]}>{c.customer_name}</Text>
              <CountBadge count={c.unread_count} />
            </View>
            <Text style={[s.muted, s.mono]}>
              {c.tracking_number} · {STATUS_LABELS[c.status]}
            </Text>
            <Text style={s.text} numberOfLines={1}>
              {c.last_sender === 'owner' ? 'You: ' : ''}
              {c.last_body ?? 'Attachment'}
            </Text>
            <Text style={s.muted}>{formatDateTime(c.last_message_at)}</Text>
          </Card>
        </Pressable>
      )}
    />
  );
}
