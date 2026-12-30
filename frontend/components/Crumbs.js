import Link from 'next/link';
import JsonLd from './JsonLd';
import { crumbLd } from '@/lib/seo';
export default function Crumbs({ items }) {
  const all = [['Home', '/'], ...items];
  return (
    <>
      <nav aria-label="You are here">
        <ol className="crumbs">
          {all.map(([name, path], i) => <li key={name}>{i < all.length - 1 ? <Link href={path}>{name}</Link> : <span aria-current="page">{name}</span>}</li>)}
        </ol>
      </nav>
      <JsonLd data={crumbLd(all)} />
    </>
  );
}
