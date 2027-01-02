'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import Field from '../Field';
import Picture from '../Picture';
import Stage3D from '../Stage3D';
import ModelEditor from './ModelEditor';
import SeoFields from './SeoFields';
import { Head, PictureInput, toNumber, useAdmin, useLoad, Wait } from './ui';
import { api } from '@/lib/client';
import { money } from '@/lib/format';

export default function Product({ id }) {
  const { can, run } = useAdmin();
  const router = useRouter();
  const { data, error, again } = useLoad(`/products/${id}`);
  const cats = useLoad(can('shoes') ? '/categories' : '');
  const [p, setP] = useState(null);
  const [busy, setBusy] = useState(false);
  const [shape, setShape] = useState(null);
  useEffect(() => { if (!data) return; setP(data.product); const { file, cols, fam } = data.product.engine || {}; setShape(file ? { ...file, cols: cols || {}, fam } : null); }, [data]);
  if (!p) return <Wait error={error} />;
  const set = (more) => setP({ ...p, ...more });
  const f = (key, label, more = {}) => <Field label={label} value={p[key] ?? ''} onChange={(e) => set({ [key]: e.target.value })} {...more} />;
  const custom = p.kind === 'custom';
  const save = async () => {
    setBusy(true);
    const { _id, createdAt, updatedAt, __v, engine, limits, rating, kind, model, ...body } = p;
    const r = await run(() => api(`/admin/products/${id}`, { method: 'PUT', body: {
      ...body, price: toNumber(p.price), comparePrice: toNumber(p.comparePrice), taxRate: toNumber(p.taxRate), order: toNumber(p.order) ?? 100,
      sizes: typeof p.sizes === 'string' ? p.sizes.split(',').map((s) => s.trim()).filter(Boolean).map((s) => (/^\d+(\.\d+)?$/.test(s) ? Number(s) : s)) : p.sizes,
      looks: custom ? p.looks.map(({ name, image, active }) => ({ name, image, active: active !== false })) : undefined,
      seo: { ...p.seo, qa: (p.seo?.qa || []).filter((x) => x.q.trim() && x.a.trim()) },
    } }), 'Saved. The shop shows the change at once.');
    if (r) await again();
    setBusy(false);
  };
  const moveImage = (i, by) => { const a = [...p.images]; const [x] = a.splice(i, 1); a.splice(i + by, 0, x); set({ images: a }); };
  return (
    <>
      <Head title={p.name}>
        {data.product.active ? <a className="btn line" href={`/${data.product.slug}`} target="_blank" rel="noreferrer">See in the shop</a> : null}
        {can('shoes') ? <button type="button" className="btn" onClick={save} disabled={busy}>Save</button> : null}
      </Head>
      <fieldset disabled={busy || !can('shoes')} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <div className="split">
          <div className="stack">
            <section className="panel">
              <h2>Product</h2>
              <div className="two-col">{f('name', 'Name')}{f('sku', 'Product number')}</div>
              <div className="two-col">{f('short', 'Short name')}{f('nick', 'Name on cards')}</div>
              {f('line', 'One line on cards', { maxLength: 200 })}
              {f('description', 'Description', { as: 'textarea' })}
              {custom ? null : <div className="two-col">{f('colour', 'Colour')}{f('material', 'Material')}</div>}
            </section>
            {shape ? (
              <section className="panel">
                <div className="row"><h2>3D model</h2><button type="button" className="btn line" onClick={async () => { setBusy(true); if (await run(() => api(`/admin/products/${id}/model`, { method: 'PUT', body: shape }), 'The 3D model is saved.')) await again(); setBusy(false); }}>Save the 3D model</button></div>
                <ModelEditor value={shape} onChange={setShape} />
              </section>
            ) : custom && data.product.active ? <section className="panel"><h2>3D model</h2><Stage3D slug={data.product.slug} look={0}><Picture src={p.looks[0]?.image} alt={p.name} sizes="600px" /></Stage3D></section> : null}
            {custom ? (
              <section className="panel">
                <h2>Looks</h2>
                <p className="hint">Finished designs of this product. The price of a look follows from its materials and extras.</p>
                <div className="pics">
                  {p.looks.map((l, i) => {
                    const put = (more) => set({ looks: p.looks.map((x, n) => (n === i ? { ...x, ...more } : x)) });
                    return (
                      <figure key={i}>
                        <Picture src={l.image} alt={l.name} sizes="140px" />
                        <Field label={`Look ${i}, ${money(data.lookPrices[i])}`} value={l.name} onChange={(e) => put({ name: e.target.value })} />
                        <label className="check"><input type="checkbox" checked={l.active !== false} onChange={(e) => put({ active: e.target.checked })} />Show</label>
                        <PictureInput label="New picture" onDone={(url) => put({ image: url })} />
                      </figure>
                    );
                  })}
                </div>
              </section>
            ) : null}
            <section className="panel">
              <div className="row"><h2>{custom ? 'More pictures of the first look' : 'Pictures'}</h2><PictureInput onDone={(url) => set({ images: [...p.images, { url, alt: p.name }] })} /></div>
              <p className="hint">Use 1200 by 900 pixels or larger, on a plain light ground. The first one is shown in lists and in Google.</p>
              <div className="pics">
                {p.images.map((x, i) => (
                  <figure key={x.url + i}>
                    <Picture src={x.url} alt={x.alt} sizes="140px" />
                    <Field label="Says what it shows" value={x.alt} onChange={(e) => set({ images: p.images.map((y, n) => (n === i ? { ...y, alt: e.target.value } : y)) })} />
                    <div className="acts">{i ? <button type="button" className="link" onClick={() => moveImage(i, -1)}>Forward</button> : null}<button type="button" className="link" onClick={() => set({ images: p.images.filter((_, n) => n !== i) })}>Remove</button></div>
                  </figure>
                ))}
              </div>
            </section>
            <section className="panel"><h2>Search engines and page text</h2><SeoFields value={p.seo || {}} onChange={(seo) => set({ seo })} address={`/${p.slug}`} /></section>
          </div>
          <aside className="stack">
            <section className="panel">
              <h2>In the shop</h2>
              {[['active', 'Show in the shop'], ['bestSeller', 'Best seller'], ['fresh', 'New']].map(([k, n]) => <label key={k} className="check"><input type="checkbox" checked={!!p[k]} onChange={(e) => set({ [k]: e.target.checked })} />{n}</label>)}
              <Field label="Category" as="select" value={p.type} onChange={(e) => set({ type: e.target.value })}>{(cats.data?.rows || [{ key: p.type, name: p.type }]).map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}</Field>
              {f('order', 'Place in lists', { type: 'number', hint: 'Small numbers come first' })}
              {f('slug', 'Address', { hint: 'Changing it breaks old links to this page' })}
            </section>
            <section className="panel">
              <h2>Price and tax</h2>
              {f('price', custom ? 'Starting price in rupees' : 'Price in rupees', { type: 'number', min: 0 })}
              {custom ? null : f('comparePrice', 'Old price, if reduced', { type: 'number', min: 0 })}
              <div className="two-col">{f('hsn', 'HSN code', { placeholder: 'As in settings' })}{f('taxRate', 'GST %', { type: 'number', min: 0, max: 50, placeholder: 'By rule' })}</div>
              {f('gtin', 'GTIN or barcode', { hint: 'Leave empty if you make it yourself' })}
            </section>
            <section className="panel">
              <h2>Sizes</h2>
              <Field label={custom ? 'Sizes' : 'Sizes or variants'} value={Array.isArray(p.sizes) ? p.sizes.join(', ') : p.sizes} onChange={(e) => set({ sizes: e.target.value })} hint="Separate with commas. Leave empty if there is only one." />
              <Link href="/admin/stock">Stock of this product</Link>
            </section>
            {can('shoes') ? <button type="button" className="link err" style={{ justifySelf: 'start' }} onClick={async (e) => { const b = e.currentTarget; if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Press again to delete for good'; return; } if (await run(() => api(`/admin/products/${id}`, { method: 'DELETE' }), 'Deleted.')) router.push('/admin/products'); }}>Delete this product</button> : null}
          </aside>
        </div>
      </fieldset>
    </>
  );
}
