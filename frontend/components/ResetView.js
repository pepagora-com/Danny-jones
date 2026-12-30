'use client';
import Link from 'next/link';
import { useState } from 'react';
import Field from './Field';
import { useBag } from './Bag';
import useLinkKey from './useLinkKey';
import { api } from '@/lib/client';
export default function ResetView() {
  const bag = useBag();
  const key = useLinkKey();
  const [state, set] = useState({});
  return (
    <div className="wrap page">
      <h1>Choose a new password</h1>
      {state.done ? <p role="status">Your password is changed and you are signed in. <Link href="/account">Go to your account</Link></p> : (
        <form className="form narrow" onSubmit={async (e) => {
          e.preventDefault();
          const password = new FormData(e.currentTarget).get('password');
          try {
            const r = await api('/account/reset', { body: { key: key.current, password } });
            bag.setMe(r.me);
            set({ done: true });
          } catch (x) {
            set({ error: x.fields.password || (x.fields.key ? 'Open this page with the link in our email.' : x.message) });
          }
        }}>
          <Field label="New password" name="password" type="password" autoComplete="new-password" hint="8 characters or more" error={state.error} required />
          <button className="btn">Save</button>
        </form>
      )}
    </div>
  );
}
