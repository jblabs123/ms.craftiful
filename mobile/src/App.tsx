import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer, createNavigationContainerRef, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import * as Notifications from 'expo-notifications';
import type { Design } from '@craftiful/shared';
import { api, tokenStore } from './api';
import { registerForPush } from './push';
import { OwnerProvider, useOwner } from './owner';
import { colors, Loading } from './ui';
import { CodeScreen } from './screens/CodeScreen';
import { HomeScreen } from './screens/HomeScreen';
import { ShopScreen, DesignScreen, SettingsScreen } from './screens/ShopScreens';
import { OrdersScreen, OrderScreen } from './screens/OrderScreens';
import { NotificationsScreen, MessagesScreen } from './screens/InboxScreens';

export type RootStackParams = {
  Code: undefined;
  Main: undefined;
  Order: { id: string };
  Settings: undefined;
  Design: { design?: Design; scope?: 'sticker' | 'pin' | 'both' };
};

export type TabParams = {
  Home: undefined;
  Shop: { product?: 'sticker' | 'pin' } | undefined;
  Orders: undefined;
  Notifications: undefined;
  Messages: undefined;
};

const Stack = createNativeStackNavigator<RootStackParams>();
const Tab = createBottomTabNavigator<TabParams>();
export const navigationRef = createNavigationContainerRef<RootStackParams>();

const theme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: colors.bg, primary: colors.berry } };

function Tabs() {
  const { summary } = useOwner();
  const icon = (label: string) => ({ color }: { color: string }) => (
    <Text style={{ color, fontSize: 16, fontWeight: '800' }}>{label}</Text>
  );
  return (
    <Tab.Navigator
      screenOptions={{
        tabBarActiveTintColor: colors.berry,
        tabBarInactiveTintColor: colors.muted,
        headerTitleStyle: { fontWeight: '800' },
      }}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ tabBarIcon: icon('⌂'), title: 'Home' }} />
      <Tab.Screen name="Shop" component={ShopScreen} options={{ tabBarIcon: icon('▦') }} />
      <Tab.Screen
        name="Orders"
        component={OrdersScreen}
        options={{ tabBarIcon: icon('☰'), tabBarBadge: summary?.waiting_on_owner || undefined }}
      />
      <Tab.Screen
        name="Notifications"
        component={NotificationsScreen}
        options={{ tabBarIcon: icon('!'), tabBarBadge: summary?.unread_notifications || undefined, title: 'Alerts' }}
      />
      <Tab.Screen
        name="Messages"
        component={MessagesScreen}
        options={{ tabBarIcon: icon('✉'), tabBarBadge: summary?.unread_messages || undefined }}
      />
    </Tab.Navigator>
  );
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    tokenStore.onLogout(() => setSignedIn(false));
    // The code is asked once; afterwards the stored token opens the dashboard directly.
    tokenStore
      .load()
      .then(async (t) => {
        if (!t) return;
        try {
          await api.ownerSummary();
          setSignedIn(true);
        } catch {
          // 401 clears the token via onUnauthorized; offline keeps the user signed in.
          setSignedIn(!!tokenStore.get());
        }
      })
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    if (!signedIn) return;
    registerForPush().catch((e) => console.warn('Push registration failed', e));
    // Tapping a push notification opens that order.
    const sub = Notifications.addNotificationResponseReceivedListener((res) => {
      const orderId = res.notification.request.content.data?.orderId;
      if (typeof orderId === 'string' && navigationRef.isReady()) navigationRef.navigate('Order', { id: orderId });
    });
    return () => sub.remove();
  }, [signedIn]);

  if (!ready) return <Loading />;

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <NavigationContainer ref={navigationRef} theme={theme}>
        {signedIn ? (
          <OwnerProvider>
            <Stack.Navigator>
              <Stack.Screen name="Main" component={Tabs} options={{ headerShown: false }} />
              <Stack.Screen name="Order" component={OrderScreen} options={{ title: 'Order' }} />
              <Stack.Screen name="Settings" component={SettingsScreen} options={{ title: 'Payment & settings' }} />
              <Stack.Screen name="Design" component={DesignScreen} options={{ title: 'Design', presentation: 'modal' }} />
            </Stack.Navigator>
          </OwnerProvider>
        ) : (
          <Stack.Navigator>
            <Stack.Screen name="Code" options={{ headerShown: false }}>
              {() => <CodeScreen onSignedIn={() => setSignedIn(true)} />}
            </Stack.Screen>
          </Stack.Navigator>
        )}
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
