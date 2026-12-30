'use client';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { isPrivate } from '@/lib/csp.mjs';

const KEY = 'dj.consent';
const ASK = 'dj:consent';
const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };

function start(gtmId, gaId) {
  if (document.getElementById('dj-tag')) return;
  window.dataLayer = window.dataLayer || [];
  const s = document.createElement('script');
  s.id = 'dj-tag';
  s.async = true;
  if (gtmId) {
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    s.src = `https://www.googletagmanager.com/gtm.js?id=${gtmId}`;
  } else {
    // Google reads the arguments object itself, so this cannot be an arrow function
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', gaId);
    s.src = `https://www.googletagmanager.com/gtag/js?id=${gaId}`;
  }
  document.head.append(s);
}

/** Counts visits, but only after a yes, and never on pages of a person. */
export default function Analytics({ gtmId, gaId }) {
  const path = usePathname();
  const [choice, setChoice] = useState('unknown');
  const fits = path === '/checkout' || !isPrivate(path);
  useEffect(() => {
    setChoice(read());
    const ask = () => setChoice(null);
    window.addEventListener(ASK, ask);
    return () => window.removeEventListener(ASK, ask);
  }, []);
  useEffect(() => { if (choice === 'yes' && fits) start(gtmId, gaId); }, [choice, fits, gtmId, gaId]);
  if (choice !== null || !fits) return null;
  const choose = (v) => {
    try { localStorage.setItem(KEY, v); } catch { /* private mode: asked again next time */ }
    const stop = v === 'no' && document.getElementById('dj-tag');
    setChoice(v);
    if (stop) location.reload();
  };
  return (
    <section className="consent" aria-label="Cookies">
      <p>May we count visits with Google Analytics? It uses cookies. The shop works the same without.</p>
      <div><button type="button" className="btn small line" onClick={() => choose('no')}>No, thank you</button><button type="button" className="btn small" onClick={() => choose('yes')}>Allow</button></div>
    </section>
  );
}
export const ConsentLink = () => <button type="button" className="link" onClick={() => window.dispatchEvent(new Event(ASK))}>Cookie choice</button>;
