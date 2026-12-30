'use client';
import { useState } from 'react';

/** All groups are in the page for search engines; the tabs only choose what is seen. */
export default function HomeTabs({ names, children }) {
  const [on, setOn] = useState(0);
  return (
    <>
      <div className="tabs" role="group" aria-label="Type of shoe">
        {names.map((n, i) => <button key={n} type="button" aria-pressed={i === on} onClick={() => setOn(i)}>{n}</button>)}
      </div>
      {children.map((c, i) => <div key={names[i]} hidden={i !== on}>{c}</div>)}
    </>
  );
}
