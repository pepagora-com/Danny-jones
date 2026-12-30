'use client';
export default function ErrorPage({ reset }) {
  return <main className="wrap page empty"><h1>Something went wrong</h1><p>The page did not load. Try it again; if it keeps happening, call us and we will help.</p><button type="button" className="btn" onClick={reset}>Try again</button></main>;
}
