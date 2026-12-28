import { useCallback, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { CompositeScreenProps } from '@react-navigation/native';
import { NOTIFICATION_LABELS, STATUS_LABELS, formatDateTime } from '@craftiful/shared';
import type { Notification } from '@craftiful/shared';
import type { RootStackParams, TabParams } from '../App';
import { api } from '../api';
import { SearchBox, UnreadChips } from '../filters';
import { useOwner } from '../owner';
import { PageFooter, usePaged } from '../paging';
import { Button, Card, CountBadge, ErrorText, Loading, colors, s } from '../ui';

type Props<T extends keyof TabParams> = CompositeScreenProps<BottomTabScreenProps<TabParams, T>, NativeStackScreenProps<RootStackParams>>;

export function NotificationsScreen({ navigation }: Props<'Notifications'>) {
  const { summary, refreshSummary } = useOwner();
  const [unread, setUnread] = useState(false);
  const { data, error, load, setPage } = usePaged(
    ['notification:new'],
    useCallback((page: number) => api.notifications({ page, unread }), [unread]),
  );

  const open = async (n: Notification) => {
    if (!n.is_read) {
      await api.markNotificationsRead([n.id]).catch(() => {});
      refreshSummary();
      load();
    }
    if (n.order_id) navigation.navigate('Order', { id: n.order_id });
  };

  if (!data) return error ? <ErrorText>{error}</ErrorText> : <Loading />;

  return (
    <View style={s.screen}>
      <UnreadChips
        unread={unread}
        count={summary?.unread_notifications ?? 0}
        onChange={(u) => {
          setUnread(u);
          setPage(1);
        }}
      />
      <FlatList
        key={data.page} // start each page at the top
        data={data.items}
        keyExtractor={(n) => n.id}
        ListFooterComponent={<PageFooter data={data} noun={data.total === 1 ? 'notification' : 'notifications'} error={error} onPage={setPage} />}
        contentContainerStyle={{ padding: 12, gap: 8 }}
        ListHeaderComponent={
          summary?.unread_notifications || data.items.some((n) => !n.is_read) ? (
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
        ListEmptyComponent={<Text style={[s.muted, { textAlign: 'center', marginTop: 24 }]}>{unread ? 'No unread notifications.' : 'No notifications yet.'}</Text>}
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
    </View>
  );
}

export function MessagesScreen({ navigation }: Props<'Messages'>) {
  const { summary } = useOwner();
  const [unread, setUnread] = useState(false);
  const [query, setQuery] = useState('');
  const { data, error, setPage } = usePaged(
    ['message:new'],
    useCallback((page: number) => api.conversations({ page, unread, q: query }), [unread, query]),
  );

  if (!data) return error ? <ErrorText>{error}</ErrorText> : <Loading />;

  return (
    <View style={s.screen}>
      <UnreadChips
        unread={unread}
        count={summary?.unread_messages ?? 0}
        onChange={(u) => {
          setUnread(u);
          setPage(1);
        }}
      />
      <SearchBox
        placeholder="Search buyer name or tracking no."
        onSearch={(q) => {
          setQuery(q);
          setPage(1);
        }}
      />
      <FlatList
        key={data.page} // start each page at the top
        data={data.items}
        keyExtractor={(c) => c.order_id}
        ListFooterComponent={<PageFooter data={data} noun={data.total === 1 ? 'conversation' : 'conversations'} error={error} onPage={setPage} />}
        contentContainerStyle={{ padding: 12, gap: 8 }}
        ListEmptyComponent={
          <Text style={[s.muted, { textAlign: 'center', marginTop: 24 }]}>
            {query ? 'No conversations found.' : unread ? 'No unread messages.' : 'No conversations yet. Buyers can message you from their order page.'}
          </Text>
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
    </View>
  );
}
