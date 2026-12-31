'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminContext, Wait } from './ui';
import { api } from '@/lib/client';

const MENU = [
  ['', [['/admin', 'Overview'], ['/admin/orders', 'Orders', 'orders'], ['/admin/production', 'Production', 'orders'], ['/admin/returns', 'Returns', 'return']]],
  ['Catalogue', [['/admin/products', 'Products', 'shoes stock content'], ['/admin/stock', 'Stock', 'stock shoes'], ['/admin/categories', 'Categories', 'shoes'], ['/admin/prices', 'Materials and extras', 'shoes'], ['/admin/coupons', 'Coupons', 'shoes']]],
  ['Customers', [['/admin/customers', 'Customers', 'people'], ['/admin/reviews', 'Reviews', 'people'], ['/admin/messages', 'Messages', 'msg']]],
  ['Website', [['/admin/texts', 'Texts', 'content'], ['/admin/pictures', 'Pictures', 'shoes content'], ['/admin/pages', 'Pages', 'content'], ['/admin/featured', 'Featured designs', 'content'], ['/admin/templates', 'Email texts', 'content']]],
  ['Shop', [['/admin/reports', 'Reports', 'reports'], ['/admin/staff', 'Staff', 'admin'], ['/admin/settings', 'Settings', 'admin'], ['/admin/history', 'History', 'admin']]],
];

export default function Shell({ children }) {
  const path = usePathname();
  const router = useRouter();
  const [who, setWho] = useState(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);
  const [open, setOpen] = useState(false);
  const timer = useRef();

  useEffect(() => {
    api('/admin/me').then(setWho).catch((e) => (e.status === 401 ? router.replace(`/admin/login?next=${encodeURIComponent(location.pathname)}`) : setError(e.message)));
  }, [router]);
  useEffect(() => { setOpen(false); }, [path]);
  const must = who?.me.mustChange ? '/admin/password' : who?.me.needTwoStep ? '/admin/two-step' : '';
  useEffect(() => { if (must && path !== must) router.replace(must); }, [must, path, router]);

  const say = useCallback((text, bad) => {
    setToast({ text, bad });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), bad ? 8000 : 3500);
  }, []);
  const value = useMemo(
    () =>
      who && {
        ...who, say, setWho,
        can: (r) => r.split(' ').some((x) => who.me.can.includes(x)),
        /** Run a change, tell how it went. Returns the answer or null. */
        run: async (fn, ok) => {
          try {
            const r = await fn();
            if (ok) say(ok);
            return r;
          } catch (e) {
            const first = Object.entries(e.fields || {})[0];
            say(first ? `${e.message} ${first[0]}: ${first[1]}` : e.message, true);
            if (e.status === 401) router.replace('/admin/login');
            return null;
          }
        },
      },
    [who, say, router],
  );
  if (!value || (must && path !== must)) return <div className="login"><Wait error={error} /></div>;
  const on = (href) => (href === '/admin' ? path === href : path.startsWith(href));
  return (
    <AdminContext value={value}>
      <div className="a-shell">
        <aside className={`a-nav ${open ? '' : 'closed'}`} style={{ position: undefined }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <Link href="/admin"><img src="/images/logo-ink.svg" alt="Danny & Jones" width="112" height="32" /></Link>
          <button type="button" className="btn line a-menu" aria-expanded={open} onClick={() => setOpen(!open)}>Menu</button>
          <nav aria-label="Admin">
            {MENU.map(([name, rows]) => {
              const mine = rows.filter((r) => !r[2] || value.can(r[2]));
              return mine.length ? <div key={name}>{name ? <b>{name}</b> : null}{mine.map(([href, n]) => <Link key={href} href={href} aria-current={on(href) ? 'page' : undefined}>{n}</Link>)}</div> : null;
            })}
          </nav>
          <div className="a-me">
            <span>{who.me.name}<br /><small className="hint">{who.me.roleName}</small></span>
            <Link href="/admin/password">Change password</Link>
            <Link href="/admin/two-step">Authenticator app</Link>
            <a href="/" target="_blank" rel="noreferrer">See the shop</a>
            <button type="button" className="link" onClick={() => api('/admin/logout', { method: 'POST' }).finally(() => router.replace('/admin/login'))}>Sign out</button>
          </div>
        </aside>
        <main className="a-main" id="main">{children}</main>
      </div>
      {toast ? <p className={`a-toast ${toast.bad ? 'bad' : ''}`} role={toast.bad ? 'alert' : 'status'}>{toast.text}</p> : null}
    </AdminContext>
  );
}
