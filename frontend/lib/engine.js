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
