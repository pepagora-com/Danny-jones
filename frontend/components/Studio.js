'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as E from '@/lib/design-engine';
import { loadViewer, showShoe } from '@/lib/engine';
import { api } from '@/lib/client';
import { backToShop } from '@/lib/shopify';
import { money } from '@/lib/format';
import { useBag } from './Bag';
import Dialog from './Dialog';
import Field from './Field';
import Icon from './icons';
import SizePicker from './SizePicker';

const clone = (d) => JSON.parse(JSON.stringify(d));
const VIEWS = [['right', 'Outer side'], ['left', 'Inner side'], ['front', 'Front'], ['back', 'Back'], ['top', 'Top'], ['sole', 'Sole'], ['quarter', 'Angle']];
const BELT_VIEWS = [['right', 'Front'], ['left', 'Back'], ['quarter', 'Angle'], ['top', 'From above'], ['back', 'Buckle'], ['sole', 'Inside']];
const KINDS = [['name', 'Name'], ['initials', 'Initials'], ['mark', 'House logo'], ['amp', 'House ampersand'], ['art', 'Own picture']];
const FINISH = ['print', 'foil', 'stitch', 'emboss'];

function firstDesign(data, start) {
  E.configure(data);
  const model = E.useProduct(data.product);
  if (data.design) return data.design;
  const looks = data.product.looks;
  const plain = looks.findIndex((l) => l.data.plain);
  return E.newDesign(model, start.named && looks[start.look] ? start.look : Math.max(0, plain));
}

/** With `shopify` the designer is a step inside a Shopify shop: that shop has the prices, the cart and the payment. */
export default function Studio({ data, chart, start, shopify }) {
  const { product } = data;
  const model = product.model;
  const belt = product.type === 'belts';
  const bag = useBag();
  const router = useRouter();

  const [d, setD] = useState(() => firstDesign(data, start));
  const past = useRef([]);
  const future = useRef([]);
  const now = useRef(d);
  const mergeKey = useRef(['', 0]);
  const viewer = useRef(null);
  const canvas = useRef(null);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState('loading');
  const [mode, setMode] = useState('parts');
  const [part, setPart] = useState(() => ['upper_body', 'toe_box', 'vamp'].find((p) => d.parts[p] && E.colourable(model, p)) || E.shown(model)[0]);
  const [tab, setTab] = useState('colour');
  const [family, setFamily] = useState(0);
  const [slotColour, setSlotColour] = useState(0);
  const [step, setStep] = useState(0);
  const [textId, setTextId] = useState(null);
  const [linked, setLinked] = useState(true);
  const [shoe, setShoe] = useState('L');
  const [view, setView] = useState('right');
  const [apart, setApart] = useState(false);
  const [dialog, setDialog] = useState('');
  const [toast, setToast] = useState('');
  const say = (t) => {
    setToast(t);
    clearTimeout(say.t);
    say.t = setTimeout(() => setToast(''), 4000);
  };

  const parts = useMemo(() => E.shown(model).filter((p) => d.parts[p]), [model, d.parts]);
  const build = product.engine.build || [];
  const steps = [...build.map((b) => ['build', b]), ...(product.engine.fam === 'dress' ? [['burnish', 'Hand burnish']] : [])];
  const cost = useMemo(() => {
    E.useProduct(product);
    return E.price(d);
  }, [d, product]);

  /* ---------- 3D ---------- */
  const draw = (design) => viewer.current?.ready && viewer.current.apply(E.toEngine(design));
  // A disposed viewer takes the WebGL context of its canvas with it, so each attempt has a canvas of its own (key={attempt})
  useEffect(() => {
    let stale = false;
    let v;
    const boot = async () => {
      setState('loading');
      try {
        const DJ3D = await loadViewer();
        if (stale || !canvas.current) return;
        if (!DJ3D.supported()) return setState('none');
        v = new DJ3D.Viewer(canvas.current, {
          mirror: true,
          dpr: 2,
          view: 'right',
          onPick: (id, key, at) => id && handlers.current.pick(id, key, at),
          onStart: () => setView(''),
          onError: () => !stale && setState('error'),
        });
        viewer.current = v;
        await showShoe(v, product, E.toEngine(now.current));
        await document.fonts?.ready;
        await v.settled(3000);
        if (!stale) setState('ready');
      } catch {
        if (!stale) setState('error');
      }
    };
    boot();
    return () => {
      stale = true;
      v?.dispose();
      viewer.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  // A shared or saved design
  useEffect(() => {
    if (!start.code) return;
    api(`/account/designs/${encodeURIComponent(start.code)}`)
      .then((r) => {
        E.useProduct(product);
        put(E.tidy({ ...r.design, name: r.name }, 1), true);
      })
      .catch(() => say('This saved design was not found.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start.code]);

  /* ---------- Changing the design ---------- */
  const put = (next, fresh) => {
    now.current = next;
    if (fresh) past.current = future.current = [];
    setD(next);
    draw(next);
  };
  const change = (fn, key = '') => {
    const t = Date.now();
    // Dragging a slider is one step back, not a hundred
    if (!key || mergeKey.current[0] !== key || t - mergeKey.current[1] > 1200) past.current = [...past.current.slice(-79), now.current];
    mergeKey.current = [key, t];
    future.current = [];
    const next = clone(now.current);
    fn(next);
    put(next);
  };
  const undo = () => {
    if (!past.current.length) return;
    future.current.push(now.current);
    put(past.current.pop());
  };
  const redo = () => {
    if (!future.current.length) return;
    past.current.push(now.current);
    put(future.current.pop());
  };

  const slots = E.slotsOf(model, part);
  const here = slots.includes(shoe + (view === 'left' ? 'i' : 'o')) ? shoe + (view === 'left' ? 'i' : 'o') : `${shoe}o`;
  const valueAt = (design, id, at) => design.alt?.[id]?.[at] || design.parts[id];
  const p = linked ? d.parts[part] : valueAt(d, part, here);
  const setPartValue = (fn, key) =>
    change((x) => {
      const targets = linked ? slots : [here];
      const values = {};
      for (const at of targets) {
        const v = clone(linked ? x.parts[part] : valueAt(x, part, at));
        fn(v);
        values[at] = v;
      }
      E.setAt(x, part, values);
    }, key && `${key}-${part}`);

  const choosePart = (id, move = true) => {
    setMode('parts');
    setPart(id);
    setSlotColour(0);
    const v = viewer.current;
    if (!v?.ready) return;
    v.select(id, true);
    if (move) {
      const cam = E.camOf(model, id);
      if (!cam.ex && !cam.open && v.inSide(id)) {
        v.view('right', false, { ex: 0 });
        setView('right');
      } else {
        v.focus(id, { ...cam, ex: cam.ex ? 1 : 0 });
        setView('');
      }
      setApart(!!cam.ex);
      if (!cam.ex && v.ex > 0.5) v.explodeTo(0);
      if (cam.ex && v.ex < 0.5) v.explodeTo(1);
    }
  };
  const handlers = useRef({});
  handlers.current.pick = (id, key, at) => {
    if (id === 'custom_text') {
      setMode('text');
      if (now.current.text[0]) setTextId((t) => t || now.current.text[0].id);
      return;
    }
    if (at?.shoe && at.shoe !== shoe && !belt) turnTo(at.shoe);
    const hardware = E.isClip(model, id) ? 'lace_locks' : id;
    if (parts.includes(hardware)) choosePart(hardware, false);
    else if (build.includes('tone')) {
      setMode('build');
      setStep(build.indexOf('tone'));
    }
  };

  const look = (v) => {
    setView(v);
    setApart(false);
    viewer.current?.explodeTo(0);
    viewer.current?.view(v, false, { ex: 0 });
  };
  const turnTo = (s) => {
    setShoe(s);
    if (s === 'P') return look('pair');
    viewer.current?.setShoe(s);
    if (view === 'pair' || shoe === 'P') look('right');
  };
  const goMode = (m) => {
    setMode(m);
    if (m === 'parts') return choosePart(part, false);
    viewer.current?.select(null);
  };
  const move = (by) => {
    if (mode === 'parts') choosePart(parts[(parts.indexOf(part) + by + parts.length) % parts.length]);
    else setStep((step + by + steps.length) % steps.length);
  };

  /* ---------- Parts dock ---------- */
  const tape = E.isVelcro(model, part);
  const clip = E.isClip(model, part);
  const materials = E.fits(model, part);
  const metal = p?.m === 'metal';
  const canPattern = !tape && !clip && !metal && !['thread', 'void', 'foil', 'print', 'cord', 'waxcord', 'paint'].includes(p?.m);
  const tabs = [['colour', 'Colour'], ...(canPattern ? [['pattern', 'Pattern'], ['fade', 'Fade']] : []), ...(materials.length > 1 || E.MATERIALS[p?.m]?.g ? [['material', 'Material']] : [])];
  const tabNow = tabs.some((t) => t[0] === tab) ? tab : 'colour';
  const fixed = tape ? E.tapeList(model, part) : clip ? E.CLIPC : null;
  const patternColours = p?.pt?.id && p.pt.id !== 'art' ? E.PATTERNS.find((x) => x[0] === p.pt.id)?.[2] || 0 : 0;
  const colourNow = slotColour === 0 ? p?.c : p?.pt?.c?.[slotColour - 1];
  const paint = (hex, key) =>
    setPartValue((v) => {
      if (slotColour === 0) v.c = hex;
      else if (v.pt) {
        v.pt.c = [...(v.pt.c || E.PATCOL[v.pt.id] || [])];
        v.pt.c[slotColour - 1] = hex;
      }
    }, key);
  const colours = fixed ? fixed.map(([name, hex]) => ({ name, hex })) : data.palettes[family].colours;
  const swatches = (value, onPick, list = colours, any = !fixed) => (
    <div className="scroll">
      {list.map((c) => <button key={c.hex + c.name} type="button" className="sw" style={{ '--c': c.hex }} aria-label={c.name} title={c.name} aria-pressed={value?.toLowerCase() === c.hex.toLowerCase()} onClick={() => onPick(c.hex)} />)}
      {any ? <label className="any"><input type="color" value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#888888'} onChange={(e) => onPick(e.target.value, 'any')} />Any colour</label> : null}
    </div>
  );
  const group = E.PARTS[part]?.[1];
  const toAll = () =>
    change((x) => {
      for (const id of parts) {
        if (E.PARTS[id]?.[1] !== group || id === part || E.isVelcro(model, id) || E.isClip(model, id)) continue;
        const v = clone(x.parts[id]);
        v.c = p.c;
        if (E.fits(model, id).includes(p.m)) {
          v.m = p.m;
          if (p.g) v.g = p.g;
          else delete v.g;
          for (const k of ['pt', 'gr']) p[k] ? (v[k] = clone(p[k])) : delete v[k];
        }
        E.setAt(x, id, Object.fromEntries(E.slotsOf(model, id).map((at) => [at, v])));
      }
    });
  const fee = (n) => shopify ? '' : (n ? `+${money(n)}` : 'Included');

  /* ---------- Text ---------- */
  const text = d.text.find((t) => t.id === textId) || d.text[0];
  const setText = (more, key) => change((x) => Object.assign(x.text.find((t) => t.id === text.id), more), key);
  const showPlace = (place) => look({ side_med: 'left', heel: 'back', toe: 'front', insole: 'top', strap_in: 'left' }[place] || 'right');
  const addText = (kind, src) => {
    const id = `t${Date.now().toString(36)}`;
    // Light letters on dark leather, dark ones on light
    const [r, g, b] = [1, 3, 5].map((i) => parseInt((d.parts.upper_body || p).c.slice(i, i + 2), 16));
    const ink = r * 0.3 + g * 0.59 + b * 0.11 > 150 ? '#3a2115' : '#f0d9a4';
    change((x) => x.text.push({ id, kind, value: kind === 'name' ? 'Name' : kind === 'initials' ? 'AB' : '', src, font: 'script', fin: 'print', c: ink, place: belt ? 'strap' : 'side_lat', size: 1, x: 0, y: 0, rot: 0 }));
    setTextId(id);
    showPlace(belt ? 'strap' : 'side_lat');
  };
  const file = useRef(null);
  const upload = useRef('text');
  const onFile = async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    say('Uploading your picture');
    try {
      const body = new FormData();
      body.append('file', f);
      const { url } = await api('/uploads/artwork', { body });
      if (upload.current === 'text') addText('art', url);
      else setPartValue((v) => { v.pt = { id: 'art', src: url, s: 1, r: 0, a: 1, c: [] }; delete v.gr; });
      setToast('');
    } catch (x) {
      say(x.message);
    }
  };
  const pickFile = (where) => {
    upload.current = where;
    file.current.click();
  };
  const places = Object.entries(E.PLACES).filter(([k]) => (belt ? k.startsWith('strap') : !k.startsWith('strap')));

  /* ---------- Save, share, order ---------- */
  const save = async (share) => {
    try {
      const { code } = await api('/account/designs', { body: { product: product.slug, name: d.name || '', design: d } });
      const url = `${location.origin}/studio/${product.slug}?design=${code}`;
      if (share && navigator.share) await navigator.share({ title: d.name || product.name, url }).catch(() => {});
      else if (share) {
        await navigator.clipboard.writeText(url);
        say('The link to this design is copied.');
      } else say(bag.me ? 'Saved in your account.' : 'Saved. Sign in to find your designs again on any device.');
      history.replaceState(null, '', url);
    } catch (x) {
      say(x.message || 'The link could not be copied.');
    }
  };
  const [size, setSize] = useState(() => product.sizes.find((x) => shopify?.size && String(x) === shopify.size) ?? null);
  const [width, setWidth] = useState(product.widths[0]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');
  const [picture, setPicture] = useState('');
  const widths = product.widths.map((w) => ({ key: w, name: { D: 'Regular', E: 'Wide', EE: 'Extra wide', 35: '35 mm', 40: '40 mm' }[w], fee: product.engine.widths || shopify ? 0 : data.charges.width?.[w] || 0 }));
  const widthFee = widths.find((w) => w.key === width)?.fee || 0;
  const finish = () => {
    viewer.current?.select(null);
    setPicture(viewer.current?.ready ? viewer.current.snap({ w: 1000, h: 750, view: 'right', type: 'image/webp', q: 0.86, mirror: true, pad: 1.06 }) : '');
    setDialog('done');
  };
  // The pictures for the order: every side in full size, as the workshop needs them
  const addToShopify = async () => {
    const v = viewer.current;
    if (!v?.ready) return setBusy('The 3D view is still loading. Please wait a moment.');
    setBusy('…');
    try {
      const body = new FormData();
      const views = ['right', 'left', 'front', 'back', 'top', 'sole', 'quarter'];
      const shots = [];
      for (const view of views) {
        const shot = v.snap({ w: 2400, h: 1800, view, type: 'image/jpeg', q: 0.92, bg: '#ffffff', mirror: false, pad: 1.06, ...(view === 'quarter' || belt ? {} : { shoe: 'L' }) });
        shots.push(shot);
        // A moment for the browser between two pictures, so that the page does not freeze
        await new Promise((ok) => setTimeout(ok, 0));
      }
      if (shots.some((x) => x.length < 5000)) throw new Error('The pictures of your design could not be made. Please try again.');
      body.append('data', JSON.stringify({ product: product.slug, design: d, size, width, note, views, shopifyProduct: shopify.product || undefined, shopifyVariant: shopify.variant }));
      for (const [i, x] of shots.entries()) body.append('pictures', await (await fetch(x)).blob(), `${views[i]}.jpg`);
      const { lines } = await api('/shopify/designs', { body });
      location.assign(backToShop(shopify, lines));
    } catch (x) {
      setBusy(x.message);
    }
  };
  const addToBag = async () => {
    if (size == null) return setBusy('Choose your size first.');
    if (shopify) return addToShopify();
    setBusy('…');
    let image = product.looks[d.look]?.image;
    const standard = E.isStandard(d);
    if (!standard && picture) {
      try {
        const body = new FormData();
        body.append('file', await (await fetch(picture)).blob(), 'design.webp');
        image = (await api('/uploads/previews', { body })).url;
      } catch {
        // the picture is only a help; the order holds the design itself
      }
    }
    bag.add({ product: product.slug, look: d.look, size, width, qty: 1, design: d, note, name: product.name, option: d.name || (standard ? product.looks[d.look].name : 'Own design'), image, type: product.type, price: cost.total + widthFee, sku: product.sku });
    router.push('/bag');
  };

  const buildKey = steps[step]?.[1];
  const viewList = belt ? BELT_VIEWS : VIEWS;
  return (
    <div className="studio">
      <header className="st-top">
        <Link className="ico" href={shopify ? shopify.back : `/${product.slug}`}><Icon name="back" /><span className="vh">Back to the product</span></Link>
        <Link href={shopify ? shopify.back : '/'} className="logo" aria-label={shopify ? 'Danny & Jones, back to the product' : 'Danny & Jones, home'}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/logo-ink.svg" alt="" width="112" height="32" />
        </Link>
        <div className="st-name">
          <h1>{product.nick || product.name}</h1>
          <input aria-label="Name of your design" placeholder="Name your design" maxLength={40} value={d.name || ''} onChange={(e) => change((x) => { x.name = e.target.value; }, 'name')} />
        </div>
        <div className="st-tools">
          <button type="button" className="ico" onClick={undo} disabled={!past.current.length}><Icon name="undo" size={18} /><span className="vh">Undo</span></button>
          <button type="button" className="ico" onClick={redo} disabled={!future.current.length}><Icon name="redo" size={18} /><span className="vh">Redo</span></button>
          <button type="button" className="link" onClick={() => change((x) => { const f = E.newDesign(model, x.look); Object.keys(x).forEach((k) => delete x[k]); Object.assign(x, f); })}>Reset</button>
          {shopify ? null : <button type="button" className="link" onClick={() => save(true)}>Share</button>}
          {shopify ? null : <button type="button" className="link" onClick={() => save(false)}>Save</button>}
        </div>
        {shopify ? null : <div className="st-price num" aria-live="polite"><b>{money(cost.total)}</b><span>Includes GST</span></div>}
        <button type="button" className="btn" onClick={finish}>Done</button>
      </header>

      <div className="st-stage">
        <canvas key={attempt} ref={canvas} aria-label="Your design in 3D. Drag to turn, tap a part to change it." role="img" />
        {state !== 'ready' ? (
          <div className="st-msg" role="status">
            <p>{{ loading: 'Loading the 3D shoe', none: 'This browser cannot show 3D. You can still choose colours and materials below.', error: 'The 3D view did not load. Check your connection.' }[state]}</p>
            {state === 'error' ? <button type="button" className="btn line small" onClick={() => setAttempt((n) => n + 1)}>Try again</button> : null}
          </div>
        ) : null}
        <div className="st-views">
          {belt ? null : <div className="seg" role="group" aria-label="Shoe">{[['L', 'Left'], ['R', 'Right'], ['P', 'Pair']].map(([k, n]) => <button key={k} type="button" aria-pressed={shoe === k} onClick={() => turnTo(k)}>{n}</button>)}</div>}
          {viewList.map(([k, n]) => <button key={k} type="button" aria-pressed={view === k} onClick={() => { if (shoe === 'P') setShoe('L'); look(k); }}>{n}</button>)}
        </div>
        <div className="st-side">
          <button type="button" className="ico" onClick={() => viewer.current?.zoomBy(0.8)}><Icon name="plus" /><span className="vh">Closer</span></button>
          <button type="button" className="ico" onClick={() => viewer.current?.zoomBy(1.25)}><Icon name="minus" /><span className="vh">Further away</span></button>
          <button type="button" className="ico" aria-pressed={apart} onClick={() => { const on = !apart; setApart(on); viewer.current?.explodeTo(on ? 1 : 0); viewer.current?.view('right', false, { ex: on ? 1 : 0 }); }}><Icon name="layers" /><span className="vh">Take apart</span></button>
        </div>
      </div>
      {toast ? <p className="toast" role="status">{toast}</p> : null}

      <section className="dock" aria-label="Your choices">
        <div className="dock-top">
          <button type="button" className="dock-btn" onClick={() => setDialog('parts')}><Icon name="grid" size={18} /><span>All parts</span></button>
          {mode === 'text' ? (
            <div className="mid"><div><h2>Name or logo</h2><p>{d.text.length ? `${d.text.length} on this ${belt ? 'belt' : 'pair'}` : 'Make it yours'}</p></div></div>
          ) : (
            <div className="mid">
              <button type="button" className="ico" onClick={() => move(-1)}><Icon name="left" /><span className="vh">Before</span></button>
              <div aria-live="polite">
                <h2>{mode === 'parts' ? E.partName(model, part) : buildKey === 'Hand burnish' ? buildKey : E.buildName(model, buildKey)}</h2>
                <p>{mode === 'parts' ? `${parts.indexOf(part) + 1} of ${parts.length}` : `${step + 1} of ${steps.length}`}</p>
              </div>
              <button type="button" className="ico" onClick={() => move(1)}><Icon name="right" /><span className="vh">Next</span></button>
            </div>
          )}
          {mode === 'parts' && !belt ? (
            <button type="button" className="dock-btn end" aria-pressed={!linked} title={linked ? 'A change goes on both shoes' : `A change goes only on the ${shoe === 'R' ? 'right' : 'left'} shoe`} onClick={() => setLinked(!linked)}><Icon name="link" size={18} /><span>{linked ? 'Same on both shoes' : `Only ${shoe === 'R' ? 'right' : 'left'}${slots.length > 2 ? (here[1] === 'i' ? ', inner side' : ', outer side') : ''}`}</span></button>
          ) : <span />}
        </div>

        {mode === 'parts' ? (
          <>
            <div className="dock-tabs" role="tablist">{tabs.map(([k, n]) => <button key={k} type="button" role="tab" aria-selected={tabNow === k} onClick={() => setTab(k)}>{n}</button>)}</div>
            <div className="dock-body">
              {tabNow === 'colour' ? (
                <>
                  {swatches(colourNow, paint)}
                  <div className="dock-foot">
                    <div className="fam">{fixed ? null : data.palettes.map((x, i) => <button key={x.name} type="button" aria-pressed={i === family} onClick={() => setFamily(i)}>{x.name}</button>)}</div>
                    {patternColours ? <div className="fam">{['Ground', ...Array.from({ length: patternColours }, (_, i) => `Pattern ${i + 1}`)].map((n, i) => <button key={n} type="button" aria-pressed={i === slotColour} onClick={() => setSlotColour(i)}>{n}</button>)}</div> : <b style={{ fontWeight: 550 }}>{E.colourName(p.c, metal)}</b>}
                    {fixed ? <span /> : <button type="button" className="link" onClick={toAll}>Apply to all {(E.GROUPS.find((g) => g[0] === group)?.[1] || '').toLowerCase()} parts</button>}
                  </div>
                </>
              ) : null}
              {tabNow === 'pattern' ? (
                <>
                  <div className="scroll">
                    {E.PATTERNS.map(([id, name]) => (
                      <button key={id} type="button" className="tile" aria-pressed={(p.pt?.id || 'none') === id} onClick={() => setPartValue((v) => { if (id === 'none') delete v.pt; else v.pt = { id, s: 1, r: 0, a: 1, c: [...E.PATCOL[id]] }; setSlotColour(0); })}>
                        <i style={id === 'none' ? { background: p.c } : { backgroundImage: `url(/images/swatches/p-${id}.webp)` }} /><b>{name}</b><span>{id === 'none' ? 'Plain' : fee(data.charges.pattern)}</span>
                      </button>
                    ))}
                    {(data.textures || []).filter((x) => !x.off).map((x) => (
                      <button key={x.src} type="button" className="tile" aria-pressed={p.pt?.src === x.src} onClick={() => setPartValue((v) => { v.pt = { id: 'art', src: x.src, s: 1, r: 0, a: 1, c: [] }; delete v.gr; })}>
                        <i style={{ backgroundImage: `url(${x.src})` }} /><b>{x.name}</b><span>{fee(data.charges.pattern)}</span>
                      </button>
                    ))}
                    <button type="button" className="tile" aria-pressed={p.pt?.id === 'art' && !E.textureOf(p.pt)} onClick={() => pickFile('part')}><i style={{ display: 'grid', placeItems: 'center' }}><Icon name="upload" /></i><b>Own picture</b><span>{fee(data.charges.artwork)}</span></button>
                  </div>
                  {p.pt ? (
                    <div className="ranges">
                      <label>Size <input type="range" min="0.3" max="2.5" step="0.05" value={p.pt.s || 1} onChange={(e) => setPartValue((v) => { v.pt.s = +e.target.value; }, 'ps')} /></label>
                      <label>Turn <input type="range" min="0" max="180" step="5" value={p.pt.r || 0} onChange={(e) => setPartValue((v) => { v.pt.r = +e.target.value; }, 'pr')} /></label>
                    </div>
                  ) : null}
                </>
              ) : null}
              {tabNow === 'fade' ? (
                <>
                  {swatches(p.gr?.c, (hex, k) => setPartValue((v) => { v.gr = { d: 'x', mid: 0.5, soft: 0.8, ...v.gr, c: hex }; delete v.pt; }, k && 'gr'))}
                  <div className="ranges">
                    {p.gr ? (
                      <>
                        <div className="seg" role="group" aria-label="Direction">{[['x', 'Heel to toe'], ['y', 'Up and down']].map(([k, n]) => <button key={k} type="button" aria-pressed={(p.gr.d || 'x') === k} onClick={() => setPartValue((v) => { v.gr.d = k; })}>{n}</button>)}</div>
                        <label>Middle <input type="range" min="0" max="1" step="0.02" value={p.gr.mid ?? 0.5} onChange={(e) => setPartValue((v) => { v.gr.mid = +e.target.value; }, 'gm')} /></label>
                        <button type="button" className="link" onClick={() => setPartValue((v) => { delete v.gr; })}>Remove the fade</button>
                      </>
                    ) : <span className="hint">Pick a second colour for a fade, {fee(data.charges.gradient)}</span>}
                  </div>
                </>
              ) : null}
              {tabNow === 'material' ? (
                <div className="scroll">
                  {materials.flatMap((m) => (E.MATERIALS[m].g?.map((g) => [m, ...g]) || [[m]])).map(([m, g, gn], i) => {
                    const mat = E.MATERIALS[m];
                    const on = p.m === m && (!g || (p.g || mat.g[0][0]) === g);
                    const test = clone(d);
                    E.setAt(test, part, Object.fromEntries(slots.map((at) => [at, { ...p, m, g }])));
                    E.useProduct(product);
                    const diff = E.price(test).total - cost.total;
                    return (
                      <button key={m + g + i} type="button" className="tile" aria-pressed={on} onClick={() => setPartValue((v) => { v.m = m; if (g) v.g = g; else delete v.g; if (m === 'metal') { delete v.pt; delete v.gr; } })}>
                        <i style={{ backgroundImage: mat.tex ? `url(${mat.tex})` : `url(/images/swatches/m-${g || m}.webp)` }} /><b>{gn || mat.n}</b><span>{gn ? mat.n : mat.s}{on || !diff || shopify ? '' : `, ${diff > 0 ? '+' : '−'}${money(Math.abs(diff))}`}</span>
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </>
        ) : null}

        {mode === 'build' ? (
          <div className="dock-body">
            {buildKey === 'Hand burnish' ? (
              <>
                <div className="scroll">
                  {[['off', 'None', 'Even colour'], ['light', 'Light', fee(data.charges.patina.light)], ['dark', 'Dark', fee(data.charges.patina.dark)]].map(([k, n, s]) => {
                    const on = !d.patina.on ? 'off' : d.patina.s > 0.62 ? 'dark' : 'light';
                    return <button key={k} type="button" className="tile text" aria-pressed={on === k} onClick={() => change((x) => { x.patina.on = k !== 'off'; if (k !== 'off') x.patina.s = k === 'dark' ? 0.85 : 0.5; })}><b>{n}</b><span>{s}</span></button>;
                  })}
                  <button type="button" className="tile text" aria-pressed={!!d.polish} onClick={() => change((x) => { x.polish = !x.polish; })}><b>Mirror polish on the toe</b><span>{fee(data.charges.polish)}</span></button>
                </div>
                {d.patina.on ? <div className="ranges"><label>Colour of the burnish <input type="color" value={d.patina.c} onChange={(e) => change((x) => { x.patina.c = e.target.value; }, 'pc')} /></label>{[['toe', 'Toe'], ['heel', 'Heel'], ['edge', 'Seams']].map(([k, n]) => <label key={k}>{n} <input type="range" min="0" max="1" step="0.05" value={d.patina.z[k]} onChange={(e) => change((x) => { x.patina.z[k] = +e.target.value; }, `pz${k}`)} /></label>)}</div> : null}
              </>
            ) : (
              <div className="scroll">
                {E.buildOpts(model, buildKey).map(([k, n, s]) => (
                  <button key={k} type="button" className="tile text" aria-pressed={d.build[buildKey] === k} onClick={() => { change((x) => { x.build[buildKey] = k; if (buildKey === 'tone') Object.assign(x.parts, clone(E.setTone(x))); }); if (['tone', 'sole'].includes(buildKey)) look(buildKey === 'sole' ? 'sole' : 'right'); }}>
                    <b>{n}</b><span>{s}</span><span>{fee(data.charges[buildKey]?.[k])}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {mode === 'text' ? (
          <div className="dock-body">
            <div className="text-row">
              {d.text.map((t) => <button key={t.id} type="button" className="pill" aria-pressed={t.id === text?.id} onClick={() => setTextId(t.id)}>{t.value || KINDS.find((k) => k[0] === t.kind)[1]}</button>)}
              {d.text.length < 6 ? KINDS.map(([k, n]) => <button key={k} type="button" className="link small-text" onClick={() => (k === 'art' ? pickFile('text') : addText(k))}>+ {n}{shopify ? '' : `, ${money(['name', 'initials'].includes(k) ? data.charges.text : data.charges.logo)}`}</button>) : null}
            </div>
            {text ? (
              <div className="text-row">
                {['name', 'initials', 'text'].includes(text.kind) ? (
                  <>
                    <Field label="Text" value={text.value} maxLength={text.kind === 'initials' ? 4 : E.PLACES[text.place]?.[1] || 18} onChange={(e) => setText({ value: e.target.value }, 'tv')} />
                    <Field label="Lettering" as="select" value={text.font} onChange={(e) => setText({ font: e.target.value })}>{E.FONTS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</Field>
                  </>
                ) : null}
                <Field label="Place" as="select" value={text.place} onChange={(e) => { setText({ place: e.target.value }); showPlace(e.target.value); }}>{places.map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</Field>
                {belt ? null : <Field label="Shoe" as="select" value={text.shoe || ''} onChange={(e) => setText({ shoe: e.target.value || undefined })}><option value="">Both</option><option value="L">Left</option><option value="R">Right</option></Field>}
                {text.kind === 'art' ? null : <Field label="Made as" as="select" value={text.fin} onChange={(e) => setText({ fin: e.target.value })}>{FINISH.map((f) => <option key={f} value={f}>{E.MATERIALS[f].n}{E.MATERIALS[f].up && !shopify ? ` (+${money(E.MATERIALS[f].up)})` : ''}</option>)}</Field>}
                {text.kind === 'art' || text.fin === 'emboss' ? null : <label className="any"><input type="color" value={text.c} onChange={(e) => setText({ c: e.target.value }, 'tc')} />Colour</label>}
                <div className="ranges"><label>Size <input type="range" min="0.5" max="1.8" step="0.05" value={text.size} onChange={(e) => setText({ size: +e.target.value }, 'ts')} /></label></div>
                <button type="button" className="ico" onClick={() => { change((x) => { x.text = x.text.filter((t) => t.id !== text.id); }); setTextId(null); }}><Icon name="trash" /><span className="vh">Remove</span></button>
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="dock-foot">
          <div className="fam" role="group" aria-label="What to change">
            {[['parts', 'Parts'], ...(steps.length ? [['build', belt ? 'Buckle and strap' : 'Sole and build']] : []), ['text', 'Name or logo']].map(([k, n]) => <button key={k} type="button" aria-pressed={mode === k} onClick={() => goMode(k)}>{n}</button>)}
          </div>
        </div>
      </section>
      <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={onFile} />

      <Dialog title="All parts" open={dialog === 'parts'} onClose={() => setDialog('')}>
        {E.GROUPS.map(([g, n]) => {
          const rows = parts.filter((x) => E.PARTS[x]?.[1] === g);
          return rows.length ? <div key={g}><h3>{E.groupName(model, g, n)}</h3><div className="all-parts">{rows.map((x) => <button key={x} type="button" onClick={() => { setDialog(''); choosePart(x); }}><i style={{ '--c': d.parts[x].c }} />{E.partName(model, x)}</button>)}</div></div> : null;
        })}
      </Dialog>
      <Dialog title="Your design" open={dialog === 'done'} onClose={() => { setDialog(''); setBusy(''); }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {picture ? <img className="done-pic" src={picture} alt="Your design" width="1000" height="750" /> : null}
        <SizePicker product={{ ...product, kind: 'custom', widths }} chart={chart} size={size} onSize={(s) => { setSize(s); setBusy(''); }} width={width} onWidth={setWidth} />
        <Field label="Note for the workshop, if you have one" as="textarea" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        {shopify ? null : <div className="bill num">
          <div><span>{product.name}</span><span>{money(cost.base)}</span></div>
          {cost.lines.map((l, i) => <div key={i}><span>{l.label}</span><span>{money(l.v)}</span></div>)}
          {widthFee ? <div><span>Width</span><span>{money(widthFee)}</span></div> : null}
          <div className="total"><span>Total, includes GST</span><span>{money(cost.total + widthFee)}</span></div>
        </div>}
        {busy && busy !== '…' ? <p className="err" role="alert">{busy}</p> : null}
        <button type="button" className="btn wide" onClick={addToBag} disabled={busy === '…'}>{busy === '…' ? (shopify ? 'Saving your design' : 'One moment') : shopify ? 'Add to cart' : 'Add to bag'}</button>
      </Dialog>
    </div>
  );
}
