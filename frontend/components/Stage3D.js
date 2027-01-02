'use client';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/client';
import { loadViewer, showShoe } from '@/lib/engine';

/**
 * A picture that turns into the real 3D shoe on request. Nothing heavy loads
 * before that, which keeps the page fast.
 */
export default function Stage3D({ slug, look, children, className = 'stage', label = 'Turn in 3D' }) {
  const canvas = useRef(null);
  const live = useRef({});
  const [state, setState] = useState('picture');

  const draw = async (n) => {
    const l = live.current;
    l.look = n;
    if (!l.v || !l.v.ready) return;
    l.v.apply(l.engine.toEngine(l.engine.newDesign(l.model, n)));
  };
  const start = async () => {
    setState('loading');
    try {
      const [DJ3D, engine, data] = await Promise.all([loadViewer(), import('@/lib/design-engine'), api(`/catalog/designer/${slug}`)]);
      if (!DJ3D.supported()) return setState('none');
      if (!canvas.current) return;
      engine.configure(data);
      const model = engine.useProduct(data.product);
      const v = new DJ3D.Viewer(canvas.current, { pick: false, zoom: false, pan: false, touch: 'pan-y', mirror: true });
      live.current = { v, engine, model, look };
      await showShoe(v, data.product, engine.toEngine(engine.newDesign(model, look)));
      await v.settled(4000);
      if (live.current.v !== v) return;
      if (live.current.look !== look) draw(live.current.look);
      setState('live');
    } catch {
      setState('error');
    }
  };
  useEffect(() => {
    draw(look);
  }, [look]);
  useEffect(() => () => {
    live.current.v?.dispose();
    live.current = {};
  }, []);

  return (
    <div className={className}>
      <div hidden={state === 'live'}>{children}</div>
      <canvas ref={canvas} hidden={!['loading', 'live'].includes(state)} style={state === 'loading' ? { visibility: 'hidden' } : undefined} aria-label="The shoe in 3D. Drag to turn it." role="img" />
      {state === 'picture' || state === 'error' ? <button type="button" className="btn line small stage-btn" onClick={start}>{state === 'error' ? 'Try the 3D view again' : label}</button> : null}
      {state === 'loading' || state === 'live' ? <span className="stage-btn small-text" role="status">{state === 'loading' ? 'Loading the 3D view' : 'Drag to turn'}</span> : null}
    </div>
  );
}
