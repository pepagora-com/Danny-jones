'use client';
import { useEffect, useState } from 'react';
import Field from '../Field';
import { OwnMaterials, OwnTextures } from './OwnMaterials';
import { Head, useAdmin, useLoad, Wait } from './ui';
import { api } from '@/lib/client';

const NAMES = { pattern: 'Pattern on a part', artwork: 'Own picture on a part', gradient: 'Fade on a part', text: 'Name or initials', logo: 'Logo or own picture as a mark', patina: 'Hand burnish', polish: 'Mirror polish', sole: 'Sole', welt: 'Welt', heel: 'Heel', tone: 'Sole colour', toe: 'Toe punching', trim: 'Loafer trim', clip: 'Clip or buckle', strap: 'Belt strap', width: 'Width' };
export default function Prices() {
  const { run } = useAdmin();
  const mats = useLoad('/materials');
  const charges = useLoad('/charges');
  const palettes = useLoad('/palettes');
  const [c, setC] = useState(null);
  const [m, setM] = useState([]);
  const [pal, setPal] = useState([]);
  useEffect(() => { if (charges.data) setC(charges.data.charges); }, [charges.data]);
  useEffect(() => { if (mats.data) setM(mats.data.rows); }, [mats.data]);
  useEffect(() => { if (palettes.data) setPal(palettes.data.rows); }, [palettes.data]);
  if (!c || !m.length) return <><Head title="Materials and extras" /><Wait error={mats.error || charges.error} /></>;
  const put = (row, more) => setM(m.map((x) => (x === row ? { ...row, ...more, dirty: true } : x)));
  const saveAll = async () => {
    for (const { dirty, ...row } of m.filter((x) => x.dirty)) if (!(await run(() => api(`/admin/materials/${row._id}`, { method: 'PUT', body: row })))) return;
    for (const { dirty, ...row } of pal.filter((x) => x.dirty)) if (!(await run(() => api(`/admin/palettes/${row._id}`, { method: 'PUT', body: row })))) return;
    if (await run(() => api('/admin/charges', { method: 'PUT', body: { charges: c } }), 'Saved. New prices apply to new orders.')) { mats.again(); charges.again(); palettes.again(); }
  };
  const n = (v) => Math.max(0, Number(v) || 0);
  return (
    <>
      <Head title="Materials and extras"><button type="button" className="btn" onClick={saveAll}>Save</button></Head>
      <div className="stack">
        <section className="panel flush">
          <div style={{ padding: '16px 20px' }}><h2>Materials</h2><p className="hint">Extra price in rupees for a main part. Small parts cost a share of it. Leather is included in dress shoes, sneakers and belts.</p></div>
          <div className="table-wrap"><table className="t stock-grid"><thead><tr><th>Name</th><th>Note</th><th>Extra</th><th>Surfaces, extra each</th><th>Offer</th></tr></thead>
            <tbody>{m.filter((x) => !x.own).map((x) => (
              <tr key={x._id}>
                <td><input aria-label="Name" style={{ width: 180, textAlign: 'left' }} value={x.name} onChange={(e) => put(x, { name: e.target.value })} /></td>
                <td><input aria-label="Note" style={{ width: 180, textAlign: 'left' }} value={x.note || ''} onChange={(e) => put(x, { note: e.target.value })} /></td>
                <td><input aria-label="Extra price" type="number" min="0" style={{ width: 84 }} value={x.charge} onChange={(e) => put(x, { charge: n(e.target.value) })} /></td>
                <td>{x.grains.map((g, i) => <label key={g.key} style={{ marginRight: 12, whiteSpace: 'nowrap' }}>{g.name} <input type="number" min="0" style={{ width: 72 }} value={g.charge} onChange={(e) => put(x, { grains: x.grains.map((y, k) => (k === i ? { ...y, charge: n(e.target.value) } : y)) })} /></label>)}</td>
                <td><input type="checkbox" aria-label={`Offer ${x.name}`} style={{ width: 20, minHeight: 20 }} checked={x.active} onChange={(e) => put(x, { active: e.target.checked })} /></td>
              </tr>))}</tbody></table></div>
        </section>
        <OwnMaterials />
        <OwnTextures />
        <section className="panel">
          <h2>Extras</h2>
          <div className="three-col">
            {Object.entries(c).map(([k, v]) => typeof v === 'object' ? (
              <fieldset key={k} className="stack" style={{ border: '1px solid var(--line)', borderRadius: 8, padding: 14, gap: 8 }}>
                <legend className="label">{NAMES[k] || k}</legend>
                {Object.entries(v).map(([o, x]) => <label key={o} className="row" style={{ flexWrap: 'nowrap' }}>{o}<input type="number" min="0" style={{ width: 90, minHeight: 34, border: '1px solid var(--line-strong)', borderRadius: 6, padding: '4px 8px' }} value={x} onChange={(e) => setC({ ...c, [k]: { ...v, [o]: n(e.target.value) } })} /></label>)}
              </fieldset>
            ) : <Field key={k} label={NAMES[k] || k} type="number" min="0" value={v} onChange={(e) => setC({ ...c, [k]: n(e.target.value) })} />)}
          </div>
        </section>
        <section className="panel">
          <h2>Colour sets in the designer</h2>
          {pal.map((x) => (
            <div key={x._id} className="stack" style={{ gap: 8 }}>
              <h3>{x.name}</h3>
              <div className="acts">
                {x.colours.map((k, i) => {
                  const set = (more) => setPal(pal.map((y) => (y === x ? { ...x, dirty: true, colours: more === null ? x.colours.filter((_, q) => q !== i) : x.colours.map((z, q) => (q === i ? { ...z, ...more } : z)) } : y)));
                  return <span key={i} className="stock-grid" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><input type="color" aria-label={`Colour ${k.name}`} style={{ width: 40, padding: 2 }} value={k.hex} onChange={(e) => set({ hex: e.target.value })} /><input aria-label="Name of the colour" style={{ width: 108, textAlign: 'left' }} value={k.name} onChange={(e) => set({ name: e.target.value })} /><button type="button" className="link" aria-label={`Remove ${k.name}`} onClick={() => set(null)}>Remove</button></span>;
                })}
                <button type="button" className="btn line" onClick={() => setPal(pal.map((y) => (y === x ? { ...x, dirty: true, colours: [...x.colours, { name: 'New', hex: '#888888' }] } : y)))}>Add a colour</button>
              </div>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
