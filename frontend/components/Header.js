'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import Icon from './icons';
import { useBag } from './Bag';

export default function Header({ links, promo }) {
  const { count, ready } = useBag();
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState(false);
  const input = useRef(null);

  useEffect(() => {
    setOpen(false);
    setSearch(false);
  }, [path]);
  useEffect(() => {
    if (search) input.current?.focus();
    const esc = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setSearch(false);
      }
    };
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [search]);

  const nav = (cls) => (
    <nav className={cls} aria-label="Main">
      {links.map(([href, name]) => (
        <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>{name}</Link>
      ))}
    </nav>
  );
  return (
    <header className="head">
      <a className="skip" href="#main">Skip to the content</a>
      {promo ? <p className="promo">{promo}</p> : null}
      <div className="wrap head-row">
        <button type="button" className="ico only-small" aria-expanded={open} aria-controls="small-menu" onClick={() => setOpen(!open)}>
          <Icon name={open ? 'close' : 'menu'} />
          <span className="vh">Menu</span>
        </button>
        <Link href="/" className="logo" aria-label="Danny & Jones, home">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/logo-ink.svg" alt="Danny & Jones" width="146" height="42" />
        </Link>
        {nav('nav only-wide')}
        <div className="head-tools">
          <button type="button" className="ico" aria-expanded={search} onClick={() => setSearch(!search)}>
            <Icon name="search" /><span className="vh">Search</span>
          </button>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/account" className="ico"><Icon name="user" /><span className="vh">Your account</span></a>
          <Link href="/bag" className="ico bag-ico">
            <Icon name="bag" />
            {ready && count ? <b className="count">{count}</b> : null}
            <span className="vh">Bag{ready && count ? `, ${count} inside` : ''}</span>
          </Link>
        </div>
      </div>
      {search ? (
        <form
          className="wrap search" role="search"
          onSubmit={(e) => {
            e.preventDefault();
            const q = input.current.value.trim();
            if (q) router.push(`/search?q=${encodeURIComponent(q)}`);
          }}
        >
          <label className="vh" htmlFor="q">Search the shop</label>
          <input id="q" ref={input} type="search" name="q" placeholder="Oxford, suede, belt" autoComplete="off" />
          <button className="btn small">Search</button>
        </form>
      ) : null}
      {open ? <div id="small-menu" className="only-small">{nav('small-nav wrap')}</div> : null}
    </header>
  );
}
