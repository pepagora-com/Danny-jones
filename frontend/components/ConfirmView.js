'use client';
import Link from 'next/link';
import { useState } from 'react';
import Field from './Field';
import { useBag } from './Bag';
import useLinkKey from './useLinkKey';
import { api } from '@/lib/client';
export default function ConfirmView() {
  const bag = useBag();
  const key = useLinkKey();
  const [state, set] = useState({});
  return (
    <div className="wrap page">
      <h1>Confirm your email address</h1>
      {state.done ? <p role="status">Your account is ready and you are signed in. <Link href="/account">Go to your account</Link></p> : (
        <form className="form narrow" onSubmit={async (e) => {
          e.preventDefault();
          try {
            const r = await api('/account/confirm', { body: { key: key.current, password: new FormData(e.currentTarget).get('password') } });
            bag.setMe(r.me);
            set({ done: true });
          } catch (x) {
            set({ error: x.fields.password ? x.message : x.fields.key ? 'Open this page with the link in our email.' : x.message });
          }
        }}>
          <Field label="Password" name="password" type="password" autoComplete="current-password" hint="The one you chose for this account" error={state.error} required />
          <button className="btn">Confirm</button>
        </form>
      )}
    </div>
  );
}
