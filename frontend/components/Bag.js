'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, track } from '@/lib/client';

const KEY = 'dj.bag.v1';
const Context = createContext(null);
export const useBag = () => useContext(Context);

const load = () => {
  try {
    const rows = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(rows) ? rows.filter((r) => r && r.key && r.product && r.qty > 0) : [];
  } catch {
    return [];
  }
};
const same = (a, b) => ['product', 'look', 'size', 'width', 'note'].every((k) => (a[k] ?? '') === (b[k] ?? '')) && JSON.stringify(a.design || null) === JSON.stringify(b.design || null);

/** The bag lives in the browser; prices always come from the server. Also knows who is signed in. */
export default function BagProvider({ children }) {
  const [items, setItems] = useState([]);
  const [ready, setReady] = useState(false);
  const [me, setMe] = useState(undefined);

  useEffect(() => {
    setItems(load());
    setReady(true);
    const sync = (e) => e.key === KEY && setItems(load());
    addEventListener('storage', sync); // another tab
    api('/account/me').then((r) => setMe(r.me)).catch(() => setMe(null));
    return () => removeEventListener('storage', sync);
  }, []);

  const change = useCallback((fn) => {
    const next = fn(load());
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // private mode: the bag lasts as long as the page
    }
    setItems(next);
  }, []);

  const value = useMemo(
    () => ({
      items,
      ready,
      me,
      setMe,
      count: items.reduce((n, i) => n + i.qty, 0),
      add(item) {
        track('add_to_cart', { currency: 'INR', value: item.price * item.qty, items: [{ item_id: item.sku, item_name: item.name, item_variant: item.option, price: item.price, quantity: item.qty }] });
        change((rows) => {
          const { price, sku, ...row } = item;
          const old = rows.find((r) => same(r, row));
          return old ? rows.map((r) => (r === old ? { ...r, qty: Math.min(20, r.qty + row.qty) } : r)) : [...rows, { ...row, key: Math.random().toString(36).slice(2, 12) }];
        });
      },
      setQty: (key, qty) => change((rows) => (qty < 1 ? rows.filter((r) => r.key !== key) : rows.map((r) => (r.key === key ? { ...r, qty: Math.min(20, qty) } : r)))),
      clear: () => change(() => []),
    }),
    [items, ready, me, change],
  );
  return <Context value={value}>{children}</Context>;
}
/** What the server needs to price a line. */
export const toLines = (items) => items.map(({ key, product, look, size, width, qty, design, note, image }) => ({ key, product, look, size, width, qty, design, note, image: image?.startsWith('/uploads/previews/') ? image : undefined }));
