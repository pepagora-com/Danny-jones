'use client';
import { useState } from 'react';
import Field from '../Field';
import { sendPicture, toNumber, useAdmin, useLoad } from './ui';
import { api } from '@/lib/client';

const nameOf = (file) => file.name.replace(/\.\w+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 60) || 'New';
const Pick = ({ label, onPick }) => {
  const { say } = useAdmin();
  const [busy, setBusy] = useState(false);
  return (
    <label className="btn line" style={{ cursor: 'pointer' }}>{busy ? 'Uploading' : label}
      <input type="file" accept="image/png,image/jpeg,image/webp" className="vh" disabled={busy} onChange={async (e) => {
        const f = e.target.files[0];
        e.target.value = '';
        if (!f) return;
        setBusy(true);
        try { await onPick(f); } catch (x) { say(x.message, true); }
        setBusy(false);
      }} />
    </label>
  );
};
const Swatch = ({ url }) => <span aria-hidden="true" style={{ display: 'block', height: 88, borderRadius: 8, border: '1px solid var(--line)', background: `url(${url}) center / 88px` }} />;

export function OwnMaterials() {
  const { run } = useAdmin();
  const { data, again } = useLoad('/materials');
  const [edit, setEdit] = useState({});
  const rows = data?.rows || [];
  const bases = rows.filter((m) => !m.own && UPPER.includes(m.key));
  return (
    <section className="panel">
      <div className="row"><div><h2>Your own materials</h2><p className="hint">Upload a picture of the material that repeats without a seam. Customers find it in the designer beside the other materials.</p></div>
        <Pick label="Add a material" onPick={async (f) => {
          const { url } = await sendPicture(f);
          await api('/admin/materials/own', { body: { name: nameOf(f), base: 'leather', charge: 0, scale: 0.6, texture: url } });
          await again();
        }} /></div>
      {!data || rows.some((m) => m.own) ? null : <p className="hint">None yet.</p>}
      <div className="three-col">
        {rows.filter((m) => m.own).map((m) => {
          const x = { ...m, ...edit[m._id] };
          const put = (more) => setEdit({ ...edit, [m._id]: { ...edit[m._id], ...more } });
          return (
            <form key={m._id} className="stack" style={{ gap: 10 }} onSubmit={async (e) => {
              e.preventDefault();
              if (await run(() => api(`/admin/materials/${m._id}`, { method: 'PUT', body: { name: x.name, note: x.note, base: x.base, charge: toNumber(x.charge) ?? 0, scale: x.scale, active: x.active } }), 'Saved.')) { await again(); setEdit(({ [m._id]: _, ...rest }) => rest); }
            }}>
              <Swatch url={m.texture} />
              <Field label="Name" value={x.name} onChange={(e) => put({ name: e.target.value })} required maxLength={60} />
              <Field label="Feels like" as="select" value={x.base} onChange={(e) => put({ base: e.target.value })}>{bases.map((b) => <option key={b.key} value={b.key}>{b.name}</option>)}</Field>
              <Field label="Price in rupees" type="number" min="0" value={x.charge} onChange={(e) => put({ charge: e.target.value })} />
              <Field label={`Pattern size, ${Math.round(x.scale * 100)} %`} type="range" min="0.1" max="2" step="0.05" value={x.scale} onChange={(e) => put({ scale: Number(e.target.value) })} />
              <label className="check"><input type="checkbox" checked={x.active} onChange={(e) => put({ active: e.target.checked })} />Offer it</label>
              <div className="acts"><button className="btn" disabled={!edit[m._id]}>Save</button><button type="button" className="link" onClick={async () => { if (await run(() => api(`/admin/materials/own/${m._id}`, { method: 'DELETE' }), 'Removed. Orders that use it keep it.')) again(); }}>Remove</button></div>
            </form>
          );
        })}
      </div>
    </section>
  );
}
const UPPER = ['leather', 'synthetic', 'suede', 'nubuck', 'patent', 'canvas', 'knit', 'mesh', 'knit_dense', 'knit_fused', 'recycled', 'reflective'];

export function OwnTextures() {
  const { run } = useAdmin();
  const { data, again } = useLoad('/library/texture');
  return (
    <section className="panel">
      <div className="row"><div><h2>Your own textures</h2><p className="hint">Pictures that customers can lay over a part. They find them in the designer under Pattern, at the price of a pattern.</p></div>
        <Pick label="Add a texture" onPick={async (f) => { await api('/admin/library/texture', { body: { name: nameOf(f), url: (await sendPicture(f)).url } }); await again(); }} /></div>
      {data && !data.rows.length ? <p className="hint">None yet.</p> : null}
      <div className="pics">{(data?.rows || []).map((x) => <figure key={x._id}><Swatch url={x.url} />
        <input className="lib-name" aria-label="Name" defaultValue={x.name} maxLength={60} onBlur={(e) => { const name = e.target.value.trim(); if (name && name !== x.name) run(() => api(`/admin/library/texture/${x._id}`, { method: 'PUT', body: { name } }), 'Saved.').then(again); }} />
        <button type="button" className="link" onClick={async () => { if (await run(() => api(`/admin/library/texture/${x._id}`, { method: 'DELETE' }), 'Removed.')) again(); }}>Remove</button></figure>)}</div>
    </section>
  );
}
