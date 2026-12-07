import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Alert, FlatList, Image, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, Text, TextInput, View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import {
  ALL_STATUSES, PAYMENT_LABELS, STATUS_LABELS, formatDateTime, formatPHP, formatPhone,
} from '@craftiful/shared';
import type { Message, OrderStatus, OwnerOrder, OwnerOrderListItem } from '@craftiful/shared';
import type { RootStackParams, TabParams } from '../App';
import { api, errorMessage } from '../api';
import { useLiveLoad, useOwner } from '../owner';
import { pickImage } from '../pick';
import { Button, Card, ErrorText, Field, Loading, StatusBadge, Thumb, colors, s } from '../ui';

type OrdersProps = CompositeScreenProps<BottomTabScreenProps<TabParams, 'Orders'>, NativeStackScreenProps<RootStackParams>>;

export function OrdersScreen({ navigation }: OrdersProps) {
  const { summary } = useOwner();
  const [status, setStatus] = useState<OrderStatus | ''>('');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [orders, setOrders] = useState<OwnerOrderListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => {
    api
      .ownerOrders({ status, q: query })
      .then((o) => {
        setOrders(o);
        setError(null);
      })
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setRefreshing(false));
  }, [status, query]);
  useLiveLoad(['order:updated', 'notification:new'], load);
  useEffect(load, [load]);

  return (
    <View style={s.screen}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ padding: 12, gap: 8 }} style={{ flexGrow: 0 }}>
        {(['', ...ALL_STATUSES] as const).map((st) => {
          const active = status === st;
          return (
            <Pressable
              key={st || 'all'}
              onPress={() => setStatus(st)}
              style={{
                paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1.5,
                borderColor: active ? colors.ink : colors.line, backgroundColor: active ? colors.ink : '#fff',
              }}
            >
              <Text style={{ color: active ? '#fff' : colors.ink, fontWeight: '600' }}>
                {st ? `${STATUS_LABELS[st]} ${summary?.counts[st] ?? 0}` : 'All'}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={{ paddingHorizontal: 12, paddingBottom: 8 }}>
        <TextInput
          style={s.input}
          value={q}
          onChangeText={setQ}
          onSubmitEditing={() => setQuery(q.trim())}
          placeholder="Search tracking no., name, email or phone"
          placeholderTextColor={colors.muted}
          returnKeyType="search"
          autoCapitalize="none"
        />
      </View>
      <ErrorText>{error}</ErrorText>
      {!orders ? (
        <Loading />
      ) : (
        <FlatList
          data={orders}
          keyExtractor={(o) => o.id}
          contentContainerStyle={{ padding: 12, gap: 8 }}
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            load();
          }}
          ListEmptyComponent={<Text style={[s.muted, { textAlign: 'center', marginTop: 24 }]}>No orders here.</Text>}
          renderItem={({ item: o }) => (
            <Pressable onPress={() => navigation.navigate('Order', { id: o.id })}>
              <Card>
                <View style={s.between}>
                  <Text style={[s.h2, s.mono]}>{o.tracking_number}</Text>
                  <StatusBadge status={o.status} />
                </View>
                <Text style={s.text}>
                  {o.customer_name} · {o.item_count} item{o.item_count === 1 ? '' : 's'} · {formatPHP(o.total)}
                </Text>
                <View style={s.between}>
                  <Text style={s.muted}>{formatDateTime(o.created_at)}</Text>
                  {o.status === 'approved' && o.payment_status === 'submitted' && (
                    <Text style={{ color: colors.berry, fontWeight: '700' }}>Proof to check</Text>
                  )}
                </View>
              </Card>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

export function OrderScreen({ route, navigation }: NativeStackScreenProps<RootStackParams, 'Order'>) {
  const { id } = route.params;
  const { refreshSummary } = useOwner();
  const [order, setOrder] = useState<OwnerOrder | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reasonFor, setReasonFor] = useState<'reject' | 'payment' | null>(null);

  const load = useCallback(() => {
    api
      .ownerOrder(id)
      .then((o) => {
        setOrder(o);
        navigation.setOptions({ title: o.tracking_number });
      })
      .catch((e) => setError(errorMessage(e)));
  }, [id, navigation]);
  const loadMessages = useCallback(() => {
    api
      .ownerMessages(id)
      .then((m) => {
        setMessages(m);
        refreshSummary();
      })
      .catch(() => {});
  }, [id, refreshSummary]);
  useLiveLoad(['order:updated'], load);
  useLiveLoad(['message:new'], loadMessages);

  const act = async (fn: () => Promise<OwnerOrder>) => {
    setBusy(true);
    setError(null);
    try {
      setOrder(await fn());
      refreshSummary();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const confirm = (title: string, fn: () => Promise<OwnerOrder>) =>
    Alert.alert(title, undefined, [{ text: 'Cancel', style: 'cancel' }, { text: 'Yes', onPress: () => act(fn) }]);

  if (!order) return error ? <ErrorText>{error}</ErrorText> : <Loading />;

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <ScrollView contentContainerStyle={s.content}>
        <View style={s.between}>
          <Text style={s.muted}>Placed {formatDateTime(order.created_at)}</Text>
          <StatusBadge status={order.status} />
        </View>
        <ErrorText>{error}</ErrorText>

        <Card>
          {order.status === 'pending' && (
            <View style={{ gap: 8 }}>
              <Button title="Accept order" busy={busy} onPress={() => confirm('Accept this order?', () => api.approve(order.id))} />
              <Button title="Reject" kind="danger" disabled={busy} onPress={() => setReasonFor('reject')} />
            </View>
          )}
          {order.status === 'approved' && (
            <View style={{ gap: 8 }}>
              {order.payment_status === 'submitted' ? (
                <>
                  <Button
                    title="Payment OK · In production"
                    busy={busy}
                    onPress={() => confirm('Payment checked? Start production.', () => api.startProduction(order.id))}
                  />
                  <Button title="Proof invalid" kind="danger" disabled={busy} onPress={() => setReasonFor('payment')} />
                </>
              ) : (
                <Text style={s.muted}>Waiting for the buyer’s payment proof.</Text>
              )}
            </View>
          )}
          {order.status === 'in_production' && (
            <Button title="Done · Ready to claim" busy={busy} onPress={() => confirm('Mark as ready to claim?', () => api.markReady(order.id))} />
          )}
          {order.status === 'ready_to_claim' && (
            <Button title="Mark as claimed" busy={busy} onPress={() => confirm('Has the buyer claimed it?', () => api.markClaimed(order.id))} />
          )}
          {(order.status === 'claimed' || order.status === 'rejected') && <Text style={s.muted}>This order is finished.</Text>}
        </Card>

        <Card>
          <Text style={s.h2}>Buyer</Text>
          <Text style={s.text}>{order.customer_name}</Text>
          <Text style={{ color: colors.teal }} onPress={() => Linking.openURL(`mailto:${order.customer_email}`)}>
            {order.customer_email}
          </Text>
          <Text style={{ color: colors.teal }} onPress={() => Linking.openURL(`tel:${order.customer_phone}`)}>
            {formatPhone(order.customer_phone)}
          </Text>
          {order.rejection_reason && <Text style={{ color: colors.danger }}>Rejected: {order.rejection_reason}</Text>}
        </Card>

        <Card>
          <Text style={s.h2}>Items</Text>
          {order.items.map((it) => (
            <View key={it.id} style={[s.row, { alignItems: 'flex-start' }]}>
              <Pressable onPress={() => it.design_url && Linking.openURL(it.design_url)}>
                <Thumb url={it.design_url} size={64} />
              </Pressable>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[s.text, { fontWeight: '700' }]}>
                  {it.product === 'sticker' ? 'Stickers' : 'Pins'} · {it.option_label}
                </Text>
                <Text style={s.muted}>
                  {it.is_uploaded_design ? 'Buyer upload' : `Catalog: ${it.design_title ?? 'removed'}`} · {it.quantity} × {formatPHP(it.unit_price)}
                </Text>
                {it.note && <Text style={[s.text, { fontStyle: 'italic' }]}>“{it.note}”</Text>}
                {it.design_url && (
                  <Text style={{ color: colors.teal }} onPress={() => Linking.openURL(it.design_url!)}>
                    Download full size
                  </Text>
                )}
              </View>
              <Text style={[s.text, { fontWeight: '700' }]}>{formatPHP(it.line_total)}</Text>
            </View>
          ))}
          <View style={s.between}>
            <Text style={s.h2}>Total</Text>
            <Text style={s.h2}>{formatPHP(order.total)}</Text>
          </View>
        </Card>

        <Card>
          <Text style={s.h2}>Payment</Text>
          <Text style={s.text}>{PAYMENT_LABELS[order.payment_status]}</Text>
          {order.payment_ref_no && <Text style={s.text}>Reference no.: <Text style={s.mono}>{order.payment_ref_no}</Text></Text>}
          {order.payment_proof_url && (
            <Pressable onPress={() => Linking.openURL(order.payment_proof_url!)}>
              <Image source={{ uri: order.payment_proof_url }} style={{ width: '100%', height: 320, borderRadius: 10 }} resizeMode="contain" />
            </Pressable>
          )}
        </Card>

        <Card>
          <Text style={s.h2}>History</Text>
          {order.history.map((h, i) => (
            <Text key={i} style={s.text}>
              {STATUS_LABELS[h.to_status]} · <Text style={s.muted}>{formatDateTime(h.created_at)}</Text>
              {h.note ? ` · ${h.note}` : ''}
            </Text>
          ))}
        </Card>

        <Card>
          <Text style={s.h2}>Chat with {order.customer_name}</Text>
          <ChatView
            messages={messages}
            onSend={async (body, file) => {
              const m = await api.sendOwnerMessage(order.id, body, file);
              setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
            }}
          />
        </Card>
      </ScrollView>

      <ReasonModal
        visible={!!reasonFor}
        title={reasonFor === 'reject' ? 'Reject this order' : 'Payment proof is invalid'}
        hint={reasonFor === 'reject' ? 'The buyer will see this reason.' : 'Tell the buyer what is wrong so they can upload again.'}
        onClose={() => setReasonFor(null)}
        onSubmit={async (reason) => {
          const kind = reasonFor;
          setReasonFor(null);
          await act(() => (kind === 'reject' ? api.reject(order.id, reason) : api.paymentInvalid(order.id, reason)));
        }}
      />
    </KeyboardAvoidingView>
  );
}

function ChatView({
  messages,
  onSend,
}: {
  messages: Message[];
  onSend: (body: string, file: { uri: string; name: string; type: string } | null) => Promise<void>;
}) {
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const send = async (file: { uri: string; name: string; type: string } | null = null) => {
    if (!body.trim() && !file) return;
    setBusy(true);
    setError(null);
    try {
      await onSend(body.trim(), file);
      setBody('');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 8 }}>
      <ScrollView
        ref={scrollRef}
        style={{ maxHeight: 360, backgroundColor: colors.bg, borderRadius: 10 }}
        contentContainerStyle={{ padding: 8, gap: 6 }}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
        nestedScrollEnabled
      >
        {messages.length === 0 && <Text style={[s.muted, { textAlign: 'center' }]}>No messages yet.</Text>}
        {messages.map((m) => {
          const mine = m.sender === 'owner';
          return (
            <View
              key={m.id}
              style={{
                alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '82%', padding: 10, borderRadius: 14, gap: 4,
                backgroundColor: mine ? colors.berry : '#fff', borderWidth: mine ? 0 : 1, borderColor: colors.line,
              }}
            >
              {m.attachment_url && (
                <Pressable onPress={() => Linking.openURL(m.attachment_url!)}>
                  <Thumb url={m.attachment_url} size={150} />
                </Pressable>
              )}
              {m.body && <Text style={{ color: mine ? '#fff' : colors.ink, fontSize: 15 }}>{m.body}</Text>}
              <Text style={{ color: mine ? '#ffe' : colors.muted, fontSize: 11 }}>{formatDateTime(m.created_at)}</Text>
            </View>
          );
        })}
      </ScrollView>
      <View style={s.row}>
        <Button
          title="Photo"
          kind="ghost"
          small
          disabled={busy}
          onPress={async () => {
            const img = await pickImage();
            if (img) await send(img);
          }}
        />
        <TextInput
          style={[s.input, { flex: 1 }]}
          value={body}
          onChangeText={setBody}
          placeholder="Type a message…"
          placeholderTextColor={colors.muted}
          maxLength={2000}
          multiline
        />
        <Button title="Send" small busy={busy} disabled={!body.trim()} onPress={() => send()} />
      </View>
      <ErrorText>{error}</ErrorText>
    </View>
  );
}

function ReasonModal({
  visible,
  title,
  hint,
  onClose,
  onSubmit,
}: {
  visible: boolean;
  title: string;
  hint: string;
  onClose: () => void;
  onSubmit: (reason: string) => void;
}) {
  const [reason, setReason] = useState('');
  useEffect(() => {
    if (visible) setReason('');
  }, [visible]);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 20 }}>
        <Card>
          <Text style={s.h2}>{title}</Text>
          <Text style={s.muted}>{hint}</Text>
          <Field label="Reason" value={reason} onChangeText={setReason} multiline maxLength={500} autoFocus />
          <View style={[s.row, { justifyContent: 'flex-end' }]}>
            <Button title="Cancel" kind="ghost" small onPress={onClose} />
            <Button title="Confirm" kind="danger" small disabled={!reason.trim()} onPress={() => onSubmit(reason.trim())} />
          </View>
        </Card>
      </View>
    </Modal>
  );
}
