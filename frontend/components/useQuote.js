'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/client';
import { toLines } from './Bag';

/** Prices of the bag as the server sees them, again after every change. */
export default function useQuote(items, { coupon, shipping, state } = {}) {
  const [quote, setQuote] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!items.length) return setQuote(null);
    const stop = new AbortController();
    const t = setTimeout(async () => {
      setBusy(true);
      try {
        setQuote(await api('/orders/quote', { body: { items: toLines(items), coupon: coupon || '', shipping, state: state || undefined }, signal: stop.signal }));
        setError('');
      } catch (e) {
        if (e.name !== 'AbortError') setError(e.message);
      }
      if (!stop.signal.aborted) setBusy(false);
    }, 120);
    return () => {
      clearTimeout(t);
      stop.abort();
    };
  }, [items, coupon, shipping, state]);
  return { quote, error, busy };
}
