'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import Field from '../Field';
import { Head, useAdmin } from './ui';
import { api } from '@/lib/client';
export default function Password() {
  const { me, setWho, say } = useAdmin();
  const router = useRouter();
  const [errors, setErrors] = useState({});
  return (
    <>
      <Head title="Change password" />
      <form className="panel narrow" onSubmit={async (e) => {
        e.preventDefault();
        try {
          const r = await api('/admin/password', { body: Object.fromEntries(new FormData(e.currentTarget)) });
          setWho((w) => ({ ...w, me: r.me }));
          say('Your password is changed.');
          router.push('/admin');
        } catch (x) {
          setErrors(x.fields);
          say(x.message, true);
        }
      }}>
        {me.mustChange ? <p className="note">Choose your own password before you go on.</p> : null}
        <Field label="Current password" name="current" type="password" autoComplete="current-password" error={errors.current} required />
        <Field label="New password" name="password" type="password" autoComplete="new-password" error={errors.password} hint="10 characters or more" required />
        <button className="btn">Save</button>
      </form>
    </>
  );
}
