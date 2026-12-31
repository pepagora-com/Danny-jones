'use client';

let waiting;
/** Load the 3D viewer (three.js and the shoe renderer) once, and only when somebody wants it. */
export function loadViewer() {
  if (window.DJ3D) return Promise.resolve(window.DJ3D);
  waiting ||= new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = '/engine/dj3d.js';
    s.onload = () => {
      Object.assign(window.DJ3D.paths, { models: '/engine/models/', tex: '/engine/tex/' });
      ok(window.DJ3D);
    };
    s.onerror = () => {
      waiting = null;
      s.remove();
      no(new Error('The 3D view did not load. Check your connection and try again.'));
    };
    document.head.append(s);
  });
  return waiting;
}

/** What the viewer needs to show an uploaded 3D file: the file, its turn, and which mesh is which part. */
export async function readModel(file) {
  const res = await fetch(file.url);
  if (!res.ok) throw new Error('The 3D file did not load.');
  const [rx, ry, rz] = file.turn;
  return { buffer: await res.arrayBuffer(), map: Object.fromEntries(file.map), rx, ry, rz };
}
/** Show a product. Its shape is one of the shop's own or a file uploaded in the admin. */
export const showShoe = async (viewer, product, design) =>
  viewer.load(product.model, design, product.engine?.file ? await readModel(product.engine.file) : undefined);
