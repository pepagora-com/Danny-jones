'use client';
import { useEffect, useState } from 'react';
import Field from '../Field';
import { Head, PictureInput, useAdmin, useLoad, Wait } from './ui';
import { api } from '@/lib/client';

const PAGES = { home: 'Home page', site: 'Menu and footer', shoe: 'Product pages', order: 'Order pages' };
const SECTIONS = { hero: 'Opening', pick: 'Shoes to customise', apart: 'What you can change', how: 'How it works', trend: 'Trending designs', sets: 'Collections', best: 'Best sellers', fresh: 'New arrivals', story: 'Our story', feat: 'Featured designs', reviews: 'Reviews', news: 'Email sign up', menu: 'Menu', logo: 'Logo', foot: 'Footer', btn: 'Buttons', heads: 'Headings', done: 'Thank you', help: 'Help' };
const isPicture = (k, v) => /^(img|i\d)$/.test(k) || /^\/(images|uploads)\//.test(v);
const LABEL = { imgAlt: 'Words for the picture', i1Alt: 'Words for picture 1', i2Alt: 'Words for picture 2', i3Alt: 'Words for picture 3', i4Alt: 'Words for picture 4', title: 'Heading', text: 'Text', text2: 'Second text', cta: 'Button', cta2: 'Second link', top: 'Small line', make: 'Main button', add: 'Second button', line: 'Last line', spec: 'Specifications', qa: 'Questions', more: 'Other products' };
export default function Texts() {
  const { run } = useAdmin();
  const { data, error } = useLoad('/content');
  const [c, setC] = useState(null);
  const [page, setPage] = useState('home');
  useEffect(() => { if (data) setC(data.content); }, [data]);
  if (!c) return <><Head title="Texts" /><Wait error={error} /></>;
  const set = (s, k, v) => setC((x) => ({ ...x, [page]: { ...x[page], [s]: { ...x[page][s], [k]: v } } }));
  return (
    <>
      <Head title="Texts"><button type="button" className="btn" onClick={() => run(() => api('/admin/content', { method: 'PUT', body: { content: c } }), 'Saved. The website shows the new texts.')}>Save</button></Head>
      <div className="stages" role="group" aria-label="Page">{Object.keys(c).map((k) => <button key={k} type="button" aria-pressed={k === page} onClick={() => setPage(k)}>{PAGES[k] || k}</button>)}</div>
      <div className="two-col">
        {Object.entries(c[page]).filter(([s]) => s !== 'logo').map(([s, f]) => (
          <section key={s} className="panel">
            <h2>{SECTIONS[s] || s}</h2>
            {Object.entries(f).map(([k, v]) => isPicture(k, v) ? (
              <div key={k} className="row">{/* eslint-disable-next-line @next/next/no-img-element */}{v ? <img src={v} alt="" width="96" height="72" style={{ objectFit: 'contain' }} /> : <span className="hint">The 3D shoe</span>}<span className="acts"><PictureInput label="New picture" onDone={(url) => set(s, k, url)} />{s === 'hero' && v ? <button type="button" className="link" onClick={() => set(s, k, '')}>Use the shoe again</button> : null}</span></div>
            ) : <Field key={k} label={LABEL[k] || k.replace(/^t(\d)/, 'Heading $1').replace(/^p(\d)/, 'Text $1').replace(/^m(\d)/, 'Link $1')} as={v.length > 70 ? 'textarea' : 'input'} value={v} onChange={(e) => set(s, k, e.target.value)} />)}
          </section>
        ))}
      </div>
    </>
  );
}
