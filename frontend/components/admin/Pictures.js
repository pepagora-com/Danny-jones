'use client';
import { useState } from 'react';
import Dialog from '../Dialog';
import Field from '../Field';
import Picture from '../Picture';
import { Head, PictureInput, sendPicture, useAdmin, useLoad, Wait } from './ui';
import { api } from '@/lib/client';

export default function Pictures() {
  const { run, say } = useAdmin();
  const site = useLoad('/site-pictures');
  const own = useLoad('/library/library');
  const [key, setKey] = useState('');
  const [alts, setAlts] = useState({});
  const [change, setChange] = useState(null);
  const [busy, setBusy] = useState('');
  if (!site.data) return <><Head title="Pictures" /><Wait error={site.error} /></>;
  const { groups } = site.data;
  const group = groups.find((g) => g.key === key) || groups[0];
  const library = own.data?.rows || [];
  const put = async (row, body, ok) => {
    if (!(await run(() => api(`/admin/site-pictures/${encodeURIComponent(row.slot)}`, { method: 'PUT', body }), ok))) return;
    setChange(null);
    await site.again();
  };
  const upload = async (files) => {
    for (const [i, f] of files.entries()) {
      setBusy(`Uploading ${i + 1} of ${files.length}`);
      try {
        const p = await sendPicture(f);
        await api('/admin/library/library', { body: { name: f.name.slice(0, 60), ...p } });
      } catch (e) {
        say(`${f.name}: ${e.message}`, true);
      }
    }
    setBusy('');
    own.again();
  };
  return (
    <>
      <Head title="Pictures" />
      <div className="stack">
        <section className="panel">
          <h2>Pictures on the website</h2>
          <p className="hint">Replace any picture. PNG, JPG or WebP up to 12 MB. The website shows the new one at once.</p>
          {group ? (
            <>
              <Field label="Which pictures" as="select" value={group.key} onChange={(e) => setKey(e.target.value)}>{groups.map((g) => <option key={g.key} value={g.key}>{g.name}</option>)}</Field>
              <div className="shots">
                {group.rows.map((x) => (
                  <figure key={x.slot}>
                    <Picture src={x.url} alt={x.alt || x.name} sizes="256px" />
                    <b>{x.name}</b>
                    <Field label="Words for Google and screen readers" value={alts[x.slot] ?? x.alt} maxLength={200} placeholder="Written by the shop itself" onChange={(e) => setAlts({ ...alts, [x.slot]: e.target.value })} />
                    <div className="acts">
                      <button type="button" className="btn line" onClick={() => setChange(x)}>Replace</button>
                      {alts[x.slot] !== undefined && alts[x.slot] !== x.alt ? <button type="button" className="btn" onClick={() => put(x, { alt: alts[x.slot] }, 'Words saved.')}>Save words</button> : null}
                      {x.changed ? <button type="button" className="link" onClick={() => put(x, { first: true }, 'The first picture is back.')}>Put the first one back</button> : null}
                    </div>
                  </figure>
                ))}
              </div>
            </>
          ) : null}
        </section>
        <section className="panel">
          <div className="row"><div><h2>Your uploads</h2><p className="hint">Keep pictures here, ready to use on the website.</p></div>
            <label className="btn line" style={{ cursor: 'pointer' }}>{busy || 'Upload pictures'}<input type="file" multiple accept="image/png,image/jpeg,image/webp" className="vh" disabled={!!busy} onChange={(e) => { const files = [...e.target.files]; e.target.value = ''; upload(files); }} /></label></div>
          {own.data && !library.length ? <p className="hint">No uploads yet.</p> : null}
          <div className="shots">{library.map((x) => <figure key={x._id}><Picture src={x.url} alt={x.name} sizes="256px" /><b>{x.name}</b><span className="hint">{x.width} by {x.height} pixels</span><div className="acts"><button type="button" className="link" onClick={async () => { if (await run(() => api(`/admin/library/library/${x._id}`, { method: 'DELETE' }), 'Removed from this list. Pages that show it keep it.')) own.again(); }}>Remove</button></div></figure>)}</div>
        </section>
      </div>
      <Dialog title={`Replace: ${change?.name || ''}`} open={!!change} onClose={() => setChange(null)}>
        {change ? (
          <div className="stack">
            <PictureInput label="Upload a new picture" onDone={(url) => put(change, { url }, 'Replaced.')} />
            {library.length ? <><p className="hint">Or choose one of your uploads.</p><div className="pics">{library.map((x) => <figure key={x._id}><Picture src={x.url} alt="" sizes="160px" /><button type="button" className="btn line" aria-label={`Use ${x.name}`} onClick={() => put(change, { url: x.url }, 'Replaced.')}>Use this</button></figure>)}</div></> : null}
          </div>
        ) : null}
      </Dialog>
    </>
  );
}
