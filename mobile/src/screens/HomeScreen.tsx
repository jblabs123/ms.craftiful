import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { TabParams } from '../App';
import { tokenStore } from '../api';
import { useOwner, useLiveLoad } from '../owner';
import { Button, Card, colors, s } from '../ui';

export function HomeScreen({ navigation }: BottomTabScreenProps<TabParams, 'Home'>) {
  const { summary, refreshSummary } = useOwner();
  useLiveLoad([], refreshSummary);

  const stat = (value: number | undefined, label: string, onPress: () => void) => (
    <Pressable onPress={onPress} style={{ flex: 1 }}>
      <Card>
        <Text style={{ fontSize: 30, fontWeight: '800', color: colors.ink }}>{value ?? '–'}</Text>
        <Text style={s.muted}>{label}</Text>
      </Card>
    </Pressable>
  );

  const productCard = (product: 'sticker' | 'pin', title: string, sub: string, color: string) => (
    <Pressable onPress={() => navigation.navigate('Shop', { product })} style={{ flex: 1 }}>
      <Card style={{ borderColor: color, borderWidth: 2, alignItems: 'center', paddingVertical: 28 }}>
        <Text style={{ fontSize: 22, fontWeight: '800', color }}>{title}</Text>
        <Text style={s.muted}>{sub}</Text>
      </Card>
    </Pressable>
  );

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Text style={s.h1}>Hello, Ms. Craftiful</Text>
      <View style={s.row}>
        {stat(summary?.today_new_orders, 'New orders today', () => navigation.navigate('Orders'))}
        {stat(summary?.waiting_on_owner, 'Waiting on you', () => navigation.navigate('Orders'))}
      </View>
      <View style={s.row}>
        {productCard('sticker', 'Stickers', 'Designs & set prices', colors.berry)}
        {productCard('pin', 'Pins', 'Designs & pin price', colors.teal)}
      </View>
      <View style={{ marginTop: 24 }}>
        <Button
          title="Log out of this phone"
          kind="ghost"
          onPress={() =>
            Alert.alert('Log out?', 'You will need your private code to open the dashboard again.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Log out', style: 'destructive', onPress: () => void tokenStore.logout() },
            ])
          }
        />
      </View>
    </ScrollView>
  );
}
