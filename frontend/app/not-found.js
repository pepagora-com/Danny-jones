import Link from 'next/link';
export const metadata = { title: { absolute: 'Page not found | Danny & Jones' }, robots: { index: false } };
export default function NotFound() {
  return <main className="wrap page empty"><h1>This page is not here</h1><p>The address may have changed. All shoes are one step away.</p><Link className="btn" href="/">Go to the shop</Link></main>;
}
