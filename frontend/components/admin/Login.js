'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import Field from '../Field';
import { api } from '@/lib/client';
export default function Login() {
  const router = useRouter();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <main className="login">
      <form className="panel" onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          const { me } = await api('/admin/login', { body: Object.fromEntries(new FormData(e.currentTarget)) });
          const next = new URLSearchParams(location.search).get('next');
          router.replace(me.mustChange ? '/admin/password' : next && /^\/admin(\/|$)/.test(next) ? next : '/admin');
        } catch (x) {
          setError(x.message);
          setBusy(false);
        }
      }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/logo-ink.svg" alt="Danny & Jones" width="146" height="42" />
        <h1>Staff sign in</h1>
        <Field label="Email" name="email" type="email" autoComplete="username" required />
        <Field label="Password" name="password" type="password" autoComplete="current-password" required />
        {error ? <p className="err" role="alert">{error}</p> : null}
        <button className="btn" disabled={busy}>Sign in</button>
      </form>
    </main>
  );
}
