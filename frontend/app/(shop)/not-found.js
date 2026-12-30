import Link from 'next/link';
export default function NotFound() {
  return <div className="wrap page empty"><h1>This page is not here</h1><p>The address may have changed. All shoes are one step away.</p><Link className="btn" href="/custom-shoes">See the shoes</Link></div>;
}
