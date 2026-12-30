'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import Field from '../Field';
import { Head, useAdmin } from './ui';
import { api } from '@/lib/client';

/** Connect an authenticator app: password, picture to scan, first code, recovery codes. */
export default function TwoStep() {
  const { me, setWho, say } = useAdmin();
  const router = useRouter();
  const [step, setStep] = useState(null);
  const [recovery, setRecovery] = useState(null);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const send = (path, then) => async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setErrors({});
    try {
      then(await api(path, { body }));
    } catch (x) {
      setErrors(x.fields);
      say(x.message, true);
    }
    setBusy(false);
  };
  return (
    <>
      <Head title="Authenticator app" />
      {recovery ? (
        <section className="panel narrow">
          <h2>Keep these recovery codes</h2>
          <p>Each one works once instead of a code from your phone, for example when the phone is lost. They are not shown again. Print them or put them in your password manager, not on the same phone.</p>
          <pre className="codes">{recovery.join('\n')}</pre>
          <button type="button" className="btn" onClick={() => router.push('/admin')}>I have kept them</button>
        </section>
      ) : step ? (
        <form className="panel narrow" key="confirm" onSubmit={send('/admin/two-step/confirm', (r) => { setRecovery(r.recovery); setWho((w) => ({ ...w, me: r.me })); })}>
          <p>Scan this picture with an authenticator app on your phone, such as Google Authenticator, Microsoft Authenticator or 1Password.</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={step.qr} alt="Code to scan with the authenticator app" width="240" height="240" />
          <details><summary>I cannot scan it</summary><p className="small-text">Type this key into the app: <b style={{ overflowWrap: 'anywhere' }}>{step.secret}</b></p></details>
          <Field label="Code from the app" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} error={errors.code} required />
          <button className="btn" disabled={busy}>Finish</button>
        </form>
      ) : (
        <form className="panel narrow" key="start" onSubmit={send('/admin/two-step/start', setStep)}>
          <p className={me.needTwoStep ? 'note' : ''}>{me.needTwoStep ? 'Staff sign in with a password and a code from their phone. Connect an authenticator app before you go on.' : 'Use this when you have a new phone. The old one stops working for the shop.'}</p>
          <Field label="Your password" name="password" type="password" autoComplete="current-password" error={errors.password} required />
          {me.needTwoStep ? null : <Field label="Code from your old phone, or a recovery code" name="code" autoComplete="one-time-code" error={errors.code} required />}
          <button className="btn" disabled={busy}>Go on</button>
        </form>
      )}
    </>
  );
}
