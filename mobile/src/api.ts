import * as SecureStore from 'expo-secure-store';
import { io, type Socket } from 'socket.io-client';
import { ApiClient } from '@craftiful/shared';
import type { ClientEvents, ServerEvents } from '@craftiful/shared';

export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000';
const TOKEN_KEY = 'mc_owner_token';

// The token is kept in memory and in the phone's secure storage.
let token: string | null = null;
let onLogout: (() => void) | null = null;

export const tokenStore = {
  async load() {
    token = await SecureStore.getItemAsync(TOKEN_KEY);
    return token;
  },
  get: () => token,
  async set(value: string) {
    token = value;
    await SecureStore.setItemAsync(TOKEN_KEY, value);
  },
  async clear() {
    token = null;
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  },
  onLogout(fn: () => void) {
    onLogout = fn;
  },
  /** Forgets the token on this phone and returns to the code screen. */
  async logout() {
    await tokenStore.clear();
    onLogout?.();
  },
};

export const api = new ApiClient({
  baseUrl: API_URL,
  getToken: () => token,
  onUnauthorized: () => {
    tokenStore.clear().finally(() => onLogout?.());
  },
});

export type AppSocket = Socket<ServerEvents, ClientEvents>;

export function connectSocket(): AppSocket {
  return io(API_URL, { transports: ['websocket'] });
}

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'Something went wrong. Please try again.';
}
