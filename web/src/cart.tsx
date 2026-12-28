import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Product } from '@craftiful/shared';

export type CartDesign =
  | { kind: 'upload'; file: Blob; name: string; type: string; /** Set when this is a catalog design the buyer adjusted. */ catalogTitle?: string }
  | { kind: 'catalog'; id: string; title: string; image_url: string };

export interface CartItem {
  id: string;
  product: Product;
  design: CartDesign;
  sticker_set_id: string | null;
  pin_option_id: string | null;
  /** Display only — the server recalculates every price at checkout. */
  option_label: string;
  unit_price: number;
  quantity: number;
  note: string;
}

// The cart lives in IndexedDB so uploaded design files survive a page refresh.
const DB_NAME = 'mc-cart';
const STORE = 'cart';
const KEY = 'items';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function loadCart(): Promise<CartItem[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE).objectStore(STORE).get(KEY);
    req.onsuccess = () => resolve((req.result as CartItem[] | undefined) ?? []);
    req.onerror = () => reject(req.error);
  });
}

async function saveCart(items: CartItem[]) {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(items, KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

interface CartContextValue {
  items: CartItem[];
  loaded: boolean;
  total: number;
  add: (item: Omit<CartItem, 'id'>) => void;
  update: (id: string, patch: Partial<CartItem>) => void;
  remove: (id: string) => void;
  clear: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    loadCart()
      .then(setItems)
      .catch(() => setItems([]))
      .finally(() => setLoaded(true));
  }, []);

  const commit = useCallback((next: (prev: CartItem[]) => CartItem[]) => {
    setItems((prev) => {
      const value = next(prev);
      saveCart(value).catch((err) => console.error('Could not save cart', err));
      return value;
    });
  }, []);

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      loaded,
      total: items.reduce((sum, i) => sum + i.unit_price * i.quantity, 0),
      add: (item) => commit((prev) => [...prev, { ...item, id: crypto.randomUUID() }]),
      update: (id, patch) => commit((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i))),
      remove: (id) => commit((prev) => prev.filter((i) => i.id !== id)),
      clear: () => commit(() => []),
    }),
    [items, loaded, commit],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}

/** Object URL for a blob, revoked when the component unmounts. */
export function useObjectUrl(blob: Blob | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) {
      setUrl(null);
      return;
    }
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}
