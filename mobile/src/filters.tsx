import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { DATE_PRESETS, manilaDay } from '@craftiful/shared';
import type { DatePreset, DateRange } from '@craftiful/shared';
import { Button, colors, s } from './ui';

/** A sideways-scrolling row of choices; one is active. */
export function Chips<T extends string>({ options, value, onChange }: { options: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ padding: 12, paddingBottom: 8, gap: 8 }} style={{ flexGrow: 0 }}>
      {options.map(([v, label]) => {
        const active = v === value;
        return (
          <Pressable
            key={v}
            onPress={() => onChange(v)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={{
              paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1.5,
              borderColor: active ? colors.ink : colors.line, backgroundColor: active ? colors.ink : '#fff',
            }}
          >
            <Text style={{ color: active ? '#fff' : colors.ink, fontWeight: '600' }}>{label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function UnreadChips({ unread, count, onChange }: { unread: boolean; count: number; onChange: (unread: boolean) => void }) {
  return <Chips options={[['all', 'All'], ['unread', `Unread ${count}`]]} value={unread ? 'unread' : 'all'} onChange={(v) => onChange(v === 'unread')} />;
}

export function SearchBox({ placeholder, onSearch }: { placeholder: string; onSearch: (q: string) => void }) {
  const [q, setQ] = useState('');
  return (
    <View style={{ paddingHorizontal: 12, paddingBottom: 8 }}>
      <TextInput
        style={s.input}
        value={q}
        onChangeText={(text) => {
          setQ(text);
          if (!text) onSearch(''); // clearing the box shows everything again
        }}
        onSubmitEditing={() => onSearch(q.trim())}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        returnKeyType="search"
        autoCapitalize="none"
      />
    </View>
  );
}

const toDate = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const toDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function DateFilter({
  preset,
  custom,
  onChange,
}: {
  preset: DatePreset;
  custom: DateRange;
  onChange: (preset: DatePreset, custom: DateRange) => void;
}) {
  const [picking, setPicking] = useState<'from' | 'to' | null>(null);
  const today = manilaDay();
  return (
    <View>
      <Chips
        options={DATE_PRESETS}
        value={preset}
        onChange={(p) => {
          setPicking(null);
          onChange(p, custom);
        }}
      />
      {preset === 'custom' && (
        <View style={[s.row, { paddingHorizontal: 12, paddingBottom: 8 }]}>
          <Button title={`From: ${custom.from || 'any'}`} kind="ghost" small onPress={() => setPicking('from')} />
          <Button title={`To: ${custom.to || 'any'}`} kind="ghost" small onPress={() => setPicking('to')} />
        </View>
      )}
      {picking && (
        <DateTimePicker
          key={picking}
          mode="date"
          value={toDate(custom[picking] || today)}
          minimumDate={picking === 'to' && custom.from ? toDate(custom.from) : undefined}
          maximumDate={toDate((picking === 'from' && custom.to) || today)}
          onValueChange={(_event, date) => {
            setPicking(null);
            onChange('custom', { ...custom, [picking]: toDay(date) });
          }}
          onDismiss={() => setPicking(null)}
        />
      )}
    </View>
  );
}
