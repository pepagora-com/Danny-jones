'use client';
import { useState } from 'react';
import Dialog from './Dialog';
import { money } from '@/lib/format';

export default function SizePicker({ product: p, chart, size, onSize, width, onWidth, closed = [] }) {
  const belt = p.type === 'belts';
  const shoe = p.kind === 'custom' && !belt;
  const units = belt ? ['inch', 'cm'] : ['UK', 'EU', 'US'];
  const [unit, setUnit] = useState(units[0]);
  const [guide, setGuide] = useState(false);
  if (!p.sizes.length) return null;
  const label = (s) => {
    if (belt) return unit === 'cm' ? Math.round(s * 2.54) : s;
    const row = shoe && chart.find((c) => c[0] === +s);
    return row ? row[units.indexOf(unit)] : s;
  };
  return (
    <>
      <div className="opt-head">
        <p className="label">{belt ? 'Size, from buckle to the hole you use' : 'Size'}</p>
        {shoe || belt ? (
          <div className="seg" role="group" aria-label="Size system">
            {units.map((u) => <button key={u} type="button" aria-pressed={u === unit} onClick={() => setUnit(u)}>{u}</button>)}
          </div>
        ) : null}
      </div>
      <div className="sizes" role="group" aria-label="Sizes">
        {p.sizes.map((s) => <button key={s} type="button" className="size" aria-pressed={s === size} disabled={closed.includes(s)} onClick={() => onSize(s)}>{label(s)}</button>)}
      </div>
      {shoe ? <p style={{ marginTop: 10 }}><button type="button" className="link small-text" onClick={() => setGuide(true)}>Size guide</button></p> : null}
      {p.widths.length > 1 ? (
        <fieldset style={{ border: 0, padding: 0, margin: '20px 0 0' }}>
          <legend className="label">Width</legend>
          <div className="radios">
            {p.widths.map((w) => <label key={w.key}><input type="radio" name="width" checked={w.key === width} onChange={() => onWidth(w.key)} />{w.name}{shoe ? ` (${w.key})` : ''}{w.fee ? `, +${money(w.fee)}` : ''}</label>)}
          </div>
        </fieldset>
      ) : null}
      <Dialog title="Size guide" open={guide} onClose={() => setGuide(false)}>
        <p>Stand on a sheet of paper in the evening, mark the heel and the longest toe, and measure between the marks. Take the longer foot. Between two sizes, choose the larger one.</p>
        <table className="guide">
          <thead><tr><th scope="col">UK</th><th scope="col">EU</th><th scope="col">US</th><th scope="col">Foot length</th></tr></thead>
          <tbody>{chart.map((c) => <tr key={c[0]}><td>{c[0]}</td><td>{c[1]}</td><td>{c[2]}</td><td>{c[3]} cm</td></tr>)}</tbody>
        </table>
      </Dialog>
    </>
  );
}
