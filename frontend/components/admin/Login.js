'use client';
import { useState } from 'react';
import Field from '../Field';
import { api } from '@/lib/client';
export default function Login() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [first, setFirst] = useState(null); // email and password, while the code is asked for
  return (
    <main className="login">
      <form className="panel" key={first ? 'code' : 'password'} onSubmit={async (e) => {
        e.preventDefault();
        const body = { ...first, ...Object.fromEntries(new FormData(e.currentTarget)) };
        setBusy(true);
        setError('');
        try {
          const { me, need } = await api('/admin/login', { body });
          if (need === 'code') {
            setFirst(body);
            setBusy(false);
            return;
          }
          const next = new URLSearchParams(location.search).get('next');
          location.replace(me.mustChange ? '/admin/password' : me.needTwoStep ? '/admin/two-step' : next && /^\/admin(\/|$)/.test(next) ? next : '/admin');
        } catch (x) {
          setError(x.message);
          setBusy(false);
        }
      }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/logo-ink.svg" alt="Danny & Jones" width="146" height="42" />
        <h1>Staff sign in</h1>
        {first ? (
          <Field label="Code from your authenticator app" name="code" autoComplete="one-time-code" hint="Without your phone, enter one of your recovery codes" autoFocus required />
        ) : (
          <>
            <Field label="Email" name="email" type="email" autoComplete="username" required />
            <Field label="Password" name="password" type="password" autoComplete="current-password" required />
          </>
        )}
        {error ? <p className="err" role="alert">{error}</p> : null}
        <button className="btn" disabled={busy}>Sign in</button>
        {first ? <button type="button" className="link" onClick={() => { setFirst(null); setError(''); }}>Start again</button> : null}
      </form>
    </main>
  );
}
