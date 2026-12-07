import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { CompositeScreenProps } from '@react-navigation/native';
import { formatPHP } from '@craftiful/shared';
import type { Design, DesignScope, OwnerSettings, PinOption, StickerSet } from '@craftiful/shared';
import type { RootStackParams, TabParams } from '../App';
import { api, errorMessage, tokenStore } from '../api';
import { useLiveLoad } from '../owner';
import { pickImage } from '../pick';
import { Button, Card, ErrorText, Field, Loading, colors, s } from '../ui';

type ShopProps = CompositeScreenProps<BottomTabScreenProps<TabParams, 'Shop'>, NativeStackScreenProps<RootStackParams>>;
const SCOPE_LABELS: Record<DesignScope, string> = { sticker: 'Stickers', pin: 'Pins', both: 'Stickers & pins' };

export function ShopScreen({ navigation, route }: ShopProps) {
  const product = route.params?.product ?? null;
  const [designs, setDesigns] = useState<Design[] | null>(null);
  const [sets, setSets] = useState<StickerSet[]>([]);
  const [pins, setPins] = useState<PinOption[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Gear icon (top right) opens payment QR & settings.
  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable onPress={() => navigation.navigate('Settings')} hitSlop={12} style={{ paddingHorizontal: 16 }} accessibilityLabel="Payment and settings">
          <Text style={{ fontSize: 22 }}>⚙</Text>
        </Pressable>
      ),
    });
  }, [navigation]);

  const load = useCallback(() => {
    Promise.all([api.ownerDesigns(), api.ownerStickerSets(), api.ownerPinOptions()])
      .then(([d, st, p]) => {
        setDesigns(d);
        setSets(st);
        setPins(p);
      })
      .catch((e) => setError(errorMessage(e)));
  }, []);
  useLiveLoad([], load);

  const visible = designs?.filter((d) => !product || d.scope === product || d.scope === 'both');

  const designActions = (d: Design) =>
    Alert.alert(d.title, undefined, [
      { text: 'Edit', onPress: () => navigation.navigate('Design', { design: d }) },
      {
        text: d.is_active ? 'Hide from buyers' : 'Show to buyers',
        onPress: () => api.updateDesign(d.id, { is_active: !d.is_active }).then(load).catch((e) => setError(errorMessage(e))),
      },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          Alert.alert('Delete design?', 'Past orders keep their copy of the image.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Delete', style: 'destructive', onPress: () => api.deleteDesign(d.id).then(load).catch((e) => setError(errorMessage(e))) },
          ]),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);

  if (!visible) return error ? <ErrorText>{error}</ErrorText> : <Loading />;

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <View style={s.row}>
        {([null, 'sticker', 'pin'] as const).map((p) => (
          <Button
            key={p ?? 'all'}
            small
            kind={product === p ? 'primary' : 'ghost'}
            title={p === null ? 'All' : p === 'sticker' ? 'Stickers' : 'Pins'}
            onPress={() => navigation.setParams({ product: p ?? undefined })}
          />
        ))}
      </View>
      <ErrorText>{error}</ErrorText>

      <View style={s.between}>
        <Text style={s.h2}>Catalog designs</Text>
        <Button title="+ Add" small onPress={() => navigation.navigate('Design', { scope: product ?? 'both' })} />
      </View>
      {visible.length === 0 && <Text style={s.muted}>No designs yet.</Text>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {visible.map((d) => (
          <Pressable key={d.id} onPress={() => designActions(d)} style={{ width: '48%' }}>
            <Card style={{ padding: 8, opacity: d.is_active ? 1 : 0.5 }}>
              <Image source={{ uri: d.image_url }} style={{ width: '100%', aspectRatio: 1, borderRadius: 8 }} />
              <Text style={[s.text, { fontWeight: '700' }]} numberOfLines={1}>{d.title}</Text>
              <Text style={s.muted} numberOfLines={1}>
                {SCOPE_LABELS[d.scope]}
                {!d.is_active ? ' · Hidden' : ''}
              </Text>
            </Card>
          </Pressable>
        ))}
      </View>

      {product !== 'pin' && (
        <>
          <Text style={s.h2}>Sticker set prices</Text>
          {sets.map((st) => (
            <PriceCard
              key={st.id}
              title={`Set ${st.code} · ${st.size_label} · ${st.pieces} pcs`}
              price={st.price}
              active={st.is_active}
              onSave={(patch) => api.updateStickerSet(st.id, patch).then(load)}
            />
          ))}
        </>
      )}
      {product !== 'sticker' && (
        <>
          <Text style={s.h2}>Pin price</Text>
          {pins.map((p) => (
            <PriceCard
              key={p.id}
              title={`${p.name} · ${p.size_label}`}
              price={p.price}
              active={p.is_active}
              onSave={(patch) => api.updatePinOption(p.id, patch).then(load)}
            />
          ))}
        </>
      )}
    </ScrollView>
  );
}

function PriceCard({
  title,
  price,
  active,
  onSave,
}: {
  title: string;
  price: number;
  active: boolean;
  onSave: (patch: { price?: number; is_active?: boolean }) => Promise<unknown>;
}) {
  const [value, setValue] = useState(price.toFixed(2));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setValue(price.toFixed(2)), [price]);

  const save = async (patch: { price?: number; is_active?: boolean }) => {
    setBusy(true);
    setError(null);
    try {
      await onSave(patch);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const parsed = Number(value);
  return (
    <Card>
      <View style={s.between}>
        <Text style={[s.text, { fontWeight: '700', flex: 1 }]}>{title}</Text>
        <Switch value={active} onValueChange={(v) => save({ is_active: v })} trackColor={{ true: colors.teal }} />
      </View>
      <View style={[s.row, { alignItems: 'flex-end' }]}>
        <View style={{ flex: 1 }}>
          <Field label={`Price (now ${formatPHP(price)})`} value={value} onChangeText={setValue} keyboardType="decimal-pad" />
        </View>
        <Button
          title="Save"
          kind="secondary"
          busy={busy}
          disabled={!Number.isFinite(parsed) || parsed < 0 || parsed === price}
          onPress={() => save({ price: parsed })}
        />
      </View>
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}

export function DesignScreen({ route, navigation }: NativeStackScreenProps<RootStackParams, 'Design'>) {
  const existing = route.params?.design;
  const [title, setTitle] = useState(existing?.title ?? '');
  const [category, setCategory] = useState(existing?.category ?? '');
  const [scope, setScope] = useState<DesignScope>(existing?.scope ?? route.params?.scope ?? 'both');
  const [image, setImage] = useState<{ uri: string; name: string; type: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useLayoutEffect(() => navigation.setOptions({ title: existing ? 'Edit design' : 'Add design' }), [navigation, existing]);

  const save = async () => {
    if (!title.trim()) return setError('Give the design a title.');
    if (!existing && !image) return setError('Choose an image.');
    setBusy(true);
    setError(null);
    try {
      if (existing) await api.updateDesign(existing.id, { title: title.trim(), category: category.trim() || null, scope }, image);
      else await api.createDesign({ title: title.trim(), category: category.trim() || undefined, scope }, image!);
      navigation.goBack();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  const preview = image?.uri ?? existing?.image_url;
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      {preview && <Image source={{ uri: preview }} style={{ width: '100%', aspectRatio: 1, borderRadius: 12 }} resizeMode="contain" />}
      <Button title={preview ? 'Choose a different image' : 'Choose image'} kind="secondary" onPress={async () => setImage((await pickImage()) ?? image)} />
      <Field label="Title" value={title} onChangeText={setTitle} maxLength={120} />
      <Field label="Category (optional)" value={category} onChangeText={setCategory} maxLength={60} placeholder="e.g. Anime, Floral, Pets" />
      <Text style={s.label}>Available for</Text>
      <View style={s.row}>
        {(['both', 'sticker', 'pin'] as const).map((sc) => (
          <Button key={sc} small kind={scope === sc ? 'primary' : 'ghost'} title={SCOPE_LABELS[sc]} onPress={() => setScope(sc)} />
        ))}
      </View>
      <ErrorText>{error}</ErrorText>
      <Button title="Save" onPress={save} busy={busy} />
    </ScrollView>
  );
}

export function SettingsScreen() {
  const [st, setSt] = useState<OwnerSettings | null>(null);
  const [qr, setQr] = useState<{ uri: string; name: string; type: string } | null>(null);
  const [currentCode, setCurrentCode] = useState('');
  const [newCode, setNewCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    api.ownerSettings().then(setSt).catch((e) => setError(errorMessage(e)));
  }, []);

  if (!st) return error ? <ErrorText>{error}</ErrorText> : <Loading />;

  const save = async () => {
    setBusy(true);
    setError(null);
    setMsg(null);
    try {
      const result = await api.updateOwnerSettings(
        {
          payment_method: st.payment_method ?? '',
          account_name: st.account_name ?? '',
          account_number: st.account_number ?? '',
          contact_email: st.contact_email ?? '',
          contact_phone: st.contact_phone ?? '',
          ...(newCode ? { current_code: currentCode, new_code: newCode } : {}),
        },
        qr,
      );
      if (result.token) await tokenStore.set(result.token);
      setSt(result);
      setQr(null);
      setCurrentCode('');
      setNewCode('');
      setMsg(newCode ? 'Saved. Your code was changed and every other device was logged out.' : 'Saved.');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const set = (key: keyof OwnerSettings) => (v: string) => setSt({ ...st, [key]: v });
  const qrUri = qr?.uri ?? st.payment_qr_url;

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Card>
        <Text style={s.h2}>Payment QR code</Text>
        <Text style={s.muted}>Buyers see this after you approve their order.</Text>
        {qrUri && <Image source={{ uri: qrUri }} style={{ width: 220, height: 220, alignSelf: 'center', borderRadius: 12 }} resizeMode="contain" />}
        <Button title={qrUri ? 'Replace QR code' : 'Upload QR code'} kind="secondary" onPress={async () => setQr((await pickImage()) ?? qr)} />
        <Field label="Payment method" value={st.payment_method ?? ''} onChangeText={set('payment_method')} placeholder="e.g. GCash" />
        <Field label="Account name" value={st.account_name ?? ''} onChangeText={set('account_name')} />
        <Field label="Account number (optional)" value={st.account_number ?? ''} onChangeText={set('account_number')} keyboardType="number-pad" />
      </Card>
      <Card>
        <Text style={s.h2}>Contact info</Text>
        <Field label="Email" value={st.contact_email ?? ''} onChangeText={set('contact_email')} keyboardType="email-address" autoCapitalize="none" />
        <Field label="Mobile number" value={st.contact_phone ?? ''} onChangeText={set('contact_phone')} keyboardType="phone-pad" placeholder="09XX XXX XXXX" />
      </Card>
      <Card>
        <Text style={s.h2}>Change private code</Text>
        <Text style={s.muted}>Changing the code logs out every device, including a lost phone.</Text>
        <Field label="Current code" value={currentCode} onChangeText={setCurrentCode} secureTextEntry autoCapitalize="none" />
        <Field label="New code (at least 8 characters)" value={newCode} onChangeText={setNewCode} secureTextEntry autoCapitalize="none" />
      </Card>
      <ErrorText>{error}</ErrorText>
      {msg && <Text style={{ color: '#2F855A' }}>{msg}</Text>}
      <Button title="Save settings" onPress={save} busy={busy} />
    </ScrollView>
  );
}
