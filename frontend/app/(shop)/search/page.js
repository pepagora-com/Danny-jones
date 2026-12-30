import Link from 'next/link';
import ProductCard from '@/components/ProductCard';
import { getProducts, getSite } from '@/lib/api';
export const metadata = { title: { absolute: 'Search | Danny & Jones' }, robots: { index: false, follow: true } };

export default async function Search({ searchParams }) {
  const q = String((await searchParams).q || '').trim().slice(0, 60);
  const [found, site] = await Promise.all([q ? getProducts(`limit=100&q=${encodeURIComponent(q)}`) : { products: [] }, getSite()]);
  return (
    <div className="wrap page">
      <h1>{q ? `Results for “${q}”` : 'Search'}</h1>
      {found.products.length ? (
        <div className="grid">{found.products.map((p) => <ProductCard key={p.slug} product={p} heading="h2" />)}</div>
      ) : (
        <div className="empty"><p>{q ? 'Nothing matches. Try one word, such as Oxford, suede or belt.' : 'Type what you are looking for in the search field at the top.'}</p><Link className="btn" href={`/${site.slugs.shop}`}>See all shoes</Link></div>
      )}
    </div>
  );
}
