import type { ReactNode } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';
import { STATUS_COLORS, STATUS_LABELS } from '@craftiful/shared';
import type { OrderStatus } from '@craftiful/shared';

// Ms. Craftiful brand palette (same as the website).
export const colors = {
  bg: '#FFF6E8', // cream
  card: '#FFFFFF',
  ink: '#3A2112',
  muted: '#7A5F4C',
  line: '#ECDCC6',
  berry: '#5B24A3', // primary: purple
  berrySoft: '#FBD3E4', // blush
  teal: '#C2367F', // secondary: pink-dark
  tealSoft: '#FBD3E4',
  orange: '#F4A94E',
  brown: '#924C10',
  danger: '#B4233F',
};

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Button({
  title,
  onPress,
  kind = 'primary',
  disabled,
  busy,
  small,
}: {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'danger' | 'ghost';
  disabled?: boolean;
  busy?: boolean;
  small?: boolean;
}) {
  const k = {
    primary: { bg: colors.berry, fg: '#fff', border: colors.berry },
    secondary: { bg: colors.tealSoft, fg: colors.teal, border: colors.teal },
    danger: { bg: '#fff', fg: colors.danger, border: colors.danger },
    ghost: { bg: 'transparent', fg: colors.ink, border: colors.line },
  }[kind];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      style={({ pressed }) => [
        s.btn,
        small && s.btnSmall,
        { backgroundColor: k.bg, borderColor: k.border, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 },
      ]}
    >
      {busy ? <ActivityIndicator color={k.fg} /> : <Text style={[s.btnText, { color: k.fg }, small && { fontSize: 13 }]}>{title}</Text>}
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput placeholderTextColor={colors.muted} {...props} style={[s.input, props.multiline && { minHeight: 80, textAlignVertical: 'top' }, props.style]} />
    </View>
  );
}

export function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <View style={[s.badge, { borderColor: STATUS_COLORS[status] }]}>
      <Text style={{ color: STATUS_COLORS[status], fontWeight: '700', fontSize: 12 }}>{STATUS_LABELS[status]}</Text>
    </View>
  );
}

export function CountBadge({ count }: { count: number }) {
  if (!count) return null;
  return (
    <View style={s.count}>
      <Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>{count}</Text>
    </View>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return <Text style={{ color: colors.danger, marginVertical: 6 }}>{children}</Text>;
}

export function Loading() {
  return <ActivityIndicator style={{ marginTop: 40 }} color={colors.berry} size="large" />;
}

export function Thumb({ url, size = 64 }: { url: string | null; size?: number }) {
  if (!url) return <View style={[s.thumb, { width: size, height: size }]} />;
  if (/\.pdf($|\?)/i.test(url)) {
    return (
      <View style={[s.thumb, { width: size, height: size, alignItems: 'center', justifyContent: 'center' }]}>
        <Text style={{ color: colors.berry, fontWeight: '800' }}>PDF</Text>
      </View>
    );
  }
  return <Image source={{ uri: url }} style={[s.thumb, { width: size, height: size }]} />;
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12 },
  card: {
    backgroundColor: colors.card, borderRadius: 18, padding: 14, gap: 8,
    shadowColor: '#3A2112', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 2,
  },
  h1: { fontSize: 26, fontWeight: '800', color: colors.berry, textShadowColor: colors.orange, textShadowOffset: { width: 2, height: 2 }, textShadowRadius: 0 },
  h2: { fontSize: 17, fontWeight: '700', color: colors.brown },
  text: { fontSize: 15, color: colors.ink },
  muted: { fontSize: 14, color: colors.muted },
  mono: { fontFamily: 'monospace', letterSpacing: 0.5 },
  label: { fontWeight: '600', color: colors.ink },
  input: {
    borderWidth: 1.5, borderColor: colors.line, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10,
    fontSize: 16, backgroundColor: '#fff', color: colors.ink,
  },
  btn: { borderRadius: 999, borderWidth: 1.5, paddingVertical: 12, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  btnSmall: { paddingVertical: 6, paddingHorizontal: 12 },
  btnText: { fontWeight: '700', fontSize: 15 },
  badge: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, alignSelf: 'flex-start', backgroundColor: '#fff' },
  count: { backgroundColor: colors.berry, borderRadius: 10, minWidth: 20, height: 20, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  thumb: { borderRadius: 10, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
});
