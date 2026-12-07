import { io, type Socket } from 'socket.io-client';
import { ApiClient } from '@craftiful/shared';
import type { ClientEvents, ServerEvents } from '@craftiful/shared';

const API_URL = (import.meta.env.VITE_API_URL as string | undefined) || '';
const TOKEN_KEY = 'mc_owner_token';

export const ownerToken = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export const api = new ApiClient({
  baseUrl: API_URL || window.location.origin,
  getToken: ownerToken.get,
  onUnauthorized: () => {
    ownerToken.clear();
    if (window.location.pathname.startsWith('/owner')) window.location.assign('/?owner=expired');
  },
});

export type AppSocket = Socket<ServerEvents, ClientEvents>;

export function connectSocket(): AppSocket {
  return io(API_URL || window.location.origin, { transports: ['websocket', 'polling'] });
}

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'Something went wrong. Please try again.';
}
