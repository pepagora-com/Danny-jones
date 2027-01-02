'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Field from '../Field';
import { sendModel, sendPicture, useAdmin } from './ui';
import { loadViewer, readModel } from '@/lib/engine';
import * as E from '@/lib/design-engine';

const TURNS = [['Left', 1, 90], ['Right', 1, -90], ['Tip forward', 2, 90], ['Tip back', 2, -90], ['Roll', 0, 90]];
const HEAVY = 300000;
const number = (n) => Math.round(n).toLocaleString('en-IN');

/** The product as the 3D designer sees it, before it is saved. */
const design = ({ url, turn, map, cols, fam }) => {
  const model = E.useProduct({ model: 'own-preview', name: '', price: 0, sizes: [], engine: { fam, cols, build: [], file: { url, turn, map } }, looks: [{ data: { n: 'Standard', r: {} } }] });
  return E.toEngine(E.newDesign(model, 0));
};

/**
 * Choose a 3D file, turn it the right way, and say which piece is which part.
 * value: { url, turn, map: [[piece, part]], cols: { part: colour }, fam }
 * picture: filled with a function that takes the picture for the product lists.
 */
export default function ModelEditor({ value, onChange, picture }) {
  const { say } = useAdmin();
  const canvas = useRef(null);
  const viewer = useRef(null);
  const file = useRef(null);
  const job = useRef(0);
  const [pieces, setPieces] = useState([]);
  const [busy, setBusy] = useState('');
  const { url } = value;

  // Read the stored copy, which is exactly what customers will see
  const read = useCallback(async (from) => {
    const [DJ3D, got] = await Promise.all([loadViewer(), readModel({ url: from, turn: [0, 0, 0], map: [] })]);
    const rows = new Map();
    for (const p of await DJ3D.parseGLB(got.buffer.slice(0), false)) rows.set(p.name, (rows.get(p.name) || 0) + p.tris);
    file.current = got.buffer;
    return { DJ3D, rows: [...rows] };
  }, []);

  useEffect(() => {
    if (!url || file.current) return;
    read(url).then((r) => setPieces(r.rows)).catch((e) => say(e.message, true));
  }, [url, read, say]);

  const show = JSON.stringify(value);
  useEffect(() => {
    if (!pieces.length) return;
    const mine = ++job.current;
    const wait = setTimeout(async () => {
      try {
        const DJ3D = await loadViewer();
        if (!DJ3D.supported() || !canvas.current || mine !== job.current) return;
        viewer.current ||= new DJ3D.Viewer(canvas.current, { pick: false, touch: 'pan-y', mirror: true });
        const [rx, ry, rz] = value.turn;
        await viewer.current.load('own-preview', design(value), { buffer: file.current, map: Object.fromEntries(value.map), rx, ry, rz });
      } catch (e) {
        say(e.message, true);
      }
    }, 150);
    return () => clearTimeout(wait);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show, pieces]);
  useEffect(() => () => {
    job.current = -1;
    viewer.current?.dispose();
    viewer.current = null;
  }, []);

  useEffect(() => {
    if (!picture) return;
    picture.current = async () => {
      const v = viewer.current;
      if (!v?.ready) return '';
      await v.settled(4000);
      const blob = await (await fetch(v.snap({ w: 1200, h: 900, view: 'right', type: 'image/webp', q: 0.9, mirror: true, pad: 1.06 }))).blob();
      return (await sendPicture(new File([blob], 'shoe.webp', { type: 'image/webp' }))).url;
    };
  }, [picture]);

  const choose = async (f) => {
    if (f.size > 40 * 1024 * 1024) return say('This 3D file is over 40 MB.', true);
    setBusy('Uploading and checking');
    try {
      const done = await sendModel(f);
      const { DJ3D, rows } = await read(done.url);
      // Pieces that kept their name keep their part, so a corrected file can take the place of an old one
      const old = Object.fromEntries(value.map);
      onChange({ ...value, url: done.url, map: rows.map(([n]) => [n, Object.hasOwn(old, n) ? old[n] : DJ3D.guessPart(n).replace(LETTERING, '')]) });
      setPieces(rows);
    } catch (e) {
      say(e.message, true);
    }
    setBusy('');
  };
  const turn = (axis, by) => onChange({ ...value, turn: value.turn.map((x, i) => (i === axis ? (((x + by) % 360) + 360) % 360 : x)) });
  /** Show one piece alone for a moment. */
  const find = (name) => {
    const v = viewer.current;
    if (!v?.ready) return;
    canvas.current.scrollIntoView({ block: 'nearest' });
    for (const m of v.meshes) m.visible = m.name === name;
    v.invalidate();
    clearTimeout(find.t);
    find.t = setTimeout(() => {
      if (viewer.current !== v) return;
      for (const m of v.meshes) m.visible = true;
      v.invalidate();
    }, 1600);
  };
  const total = pieces.reduce((n, p) => n + p[1], 0);
  const partOf = Object.fromEntries(value.map);
  const free = pieces.filter(([n]) => !partOf[n]).length;

  return (
    <div className="stack">
      <label className="btn line" style={{ cursor: 'pointer', justifySelf: 'start' }}>
        {busy || (url ? 'Use another 3D file' : 'Choose a 3D file')}
        <input type="file" accept=".glb,.gltf,model/gltf-binary,model/gltf+json" className="vh" disabled={!!busy} onChange={(e) => {
          const f = e.target.files[0];
          e.target.value = '';
          if (f) choose(f);
        }} />
      </label>
      <p className="hint">GLB or glTF in one file, up to 40 MB. Every part that customers may colour must be a piece of its own in the file. Colours and pictures in the file are left out, because the shop puts its own materials on the shoe.</p>
      {pieces.length ? (
        <>
          <div className="stage" style={{ maxWidth: 640 }}><canvas ref={canvas} aria-label="The uploaded shoe in 3D. Drag to turn it." role="img" /></div>
          <div className="acts" role="group" aria-label="Turn the shoe">{TURNS.map(([n, axis, by]) => <button key={n} type="button" className="btn line" onClick={() => turn(axis, by)}>{n}</button>)}</div>
          <p className="hint">Turn it until the shoe stands on its sole and the toe points left. {number(total)} triangles{total > HEAVY ? `. Phones will be slow with this file; under ${number(HEAVY)} is better` : ''}.</p>
          <Field label="Kind of shoe" as="select" value={value.fam} onChange={(e) => onChange({ ...value, fam: e.target.value })} hint="Decides which materials are included in the price, and offers hand burnishing on dress shoes.">
            <option value="dress">Dress shoe, boot or loafer</option><option value="sneaker">Sneaker or slide</option>
          </Field>
          <h3>Match pieces to parts</h3>
          <p className="hint">{free ? `${free} of ${pieces.length} pieces have no part yet. They stay grey and customers cannot change them.` : 'Every piece has a part.'} Parts of the sole share the sole colour that the customer picks.</p>
          <div className="table-wrap" style={{ maxHeight: 460, overflowY: 'auto' }}><table className="t">
            <thead><tr><th>Piece in the file</th><th className="r">Triangles</th><th>Part of the shoe</th><th>Starts in</th><th><span className="vh">Find</span></th></tr></thead>
            <tbody>{pieces.map(([name, tris]) => {
              const part = partOf[name] || '';
              return (
                <tr key={name}>
                  <td>{name}</td><td className="r">{number(tris)}</td>
                  <td><select aria-label={`Part for ${name}`} value={part} onChange={(e) => onChange({ ...value, map: value.map.map((x) => (x[0] === name ? [name, e.target.value] : x)) })}>
                    <option value="">No part</option>
                    {E.GROUPS.map(([g, title]) => <optgroup key={g} label={title}>{Object.entries(E.PARTS).filter(([k, x]) => x[1] === g && !k.startsWith('custom_') && !LETTERING.test(k)).map(([k, x]) => <option key={k} value={k}>{x[0]}</option>)}</optgroup>)}
                  </select></td>
                  <td>{E.SOLE.includes(part) ? <span className="hint">Sole colour</span> : part ? <input type="color" aria-label={`Starting colour of ${name}`} value={value.cols[part] || startColour} onChange={(e) => onChange({ ...value, cols: { ...value.cols, [part]: e.target.value } })} /> : null}</td>
                  <td><button type="button" className="link" onClick={() => find(name)}>Find</button></td>
                </tr>
              );
            })}</tbody>
          </table></div>
        </>
      ) : null}
    </div>
  );
}
/** Logos need a flat area made for them, which an uploaded file does not have */
const LETTERING = /^(tongue|heel|insole)_logo$/;
const startColour = '#c9ccd1';
