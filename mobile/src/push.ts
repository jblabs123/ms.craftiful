import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { api } from './api';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

/**
 * Asks for permission, gets this phone's Expo push token (delivered through
 * Firebase Cloud Messaging on Android) and registers it with the API.
 */
export async function registerForPush(): Promise<void> {
  if (!Device.isDevice) return; // emulators can't receive push

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('orders', {
      name: 'Orders and messages',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#C83E5B',
    });
  }

  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') {
    ({ status } = await Notifications.requestPermissionsAsync());
  }
  if (status !== 'granted') return;

  const projectId = Constants.expoConfig?.extra?.eas?.projectId || Constants.easConfig?.projectId;
  if (!projectId) {
    console.warn('No EAS projectId in app.json; push notifications are disabled. Run `eas init`.');
    return;
  }
  const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
  await api.registerDevice(data, Platform.OS === 'ios' ? 'ios' : 'android');
}
