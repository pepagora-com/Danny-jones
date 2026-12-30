'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import Field from './Field';
import { api } from '@/lib/client';
export default function TrackView() {
  const router = useRouter();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <div className="wrap page">
      <h1>Track an order</h1>
      <form className="form narrow" onSubmit={async (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget));
        setBusy(true);
        try {
          const r = await api('/orders/track', { body: f });
          router.push(`/order/${r.number}?key=${r.key}`);
        } catch (x) {
          setError(x.message);
          setBusy(false);
        }
      }}>
        <Field label="Order number" name="number" placeholder="DJ-1001" required autoComplete="off" />
        <Field label="Email or mobile number of the order" name="contact" required />
        {error ? <p className="err" role="alert">{error}</p> : null}
        <button className="btn" disabled={busy}>Show the order</button>
      </form>
    </div>
  );
}
