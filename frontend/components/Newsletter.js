'use client';
import { useState } from 'react';
import { api } from '@/lib/client';

export default function Newsletter() {
  const [state, set] = useState({});
  if (state.done) return <p role="status">Thank you. You are on the list.</p>;
  return (
    <form
      className="news" noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        const email = new FormData(e.currentTarget).get('email');
        set({ busy: true });
        try {
          await api('/catalog/newsletter', { body: { email } });
          set({ done: true });
        } catch (x) {
          set({ error: x.fields?.email || x.message });
        }
      }}
    >
      <label htmlFor="news-mail">Email</label>
      <div className="news-row">
        <input id="news-mail" name="email" type="email" autoComplete="email" placeholder="name@example.com" aria-invalid={!!state.error} aria-describedby="news-err" required />
        <button className="btn light" disabled={state.busy}>Sign up</button>
      </div>
      <p id="news-err" className="err" role="alert">{state.error}</p>
    </form>
  );
}
