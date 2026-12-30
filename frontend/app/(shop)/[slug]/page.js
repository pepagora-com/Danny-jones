import { notFound } from 'next/navigation';
import { getSite, getSitemap, resolve } from '@/lib/api';
import { meta } from '@/lib/seo';
import CategoryView from '@/components/CategoryView';
import ProductView from '@/components/ProductView';
import PageView from '@/components/PageView';

/** Categories, products and pages all live at /their-name. */
export async function generateStaticParams() {
  const map = await getSitemap();
  return [...map.categories, ...map.products, ...map.pages].filter((r) => r.slug).map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const hit = await resolve(slug);
  if (!hit) return { title: { absolute: 'Page not found | Danny & Jones' }, robots: { index: false } };
  const row = hit[hit.kind];
  const seo = row.seo || {};
  const name = row.name || row.title || seo.h1;
  return meta({
    title: seo.title || `${name} | Danny & Jones`,
    description: seo.description || row.line || row.description?.slice(0, 160),
    path: `/${row.slug}`,
    image: seo.image || (hit.kind === 'product' ? row.images[0]?.url : undefined),
    index: !seo.noindex,
  });
}

export default async function SlugPage({ params }) {
  const { slug } = await params;
  const [hit, site] = await Promise.all([resolve(slug), getSite()]);
  if (!hit) notFound();
  if (hit.kind === 'product') return <ProductView product={hit.product} site={site} />;
  if (hit.kind === 'category') return <CategoryView page={hit.category} type={hit.category.key} site={site} />;
  if (['shop', 'ready', 'design'].includes(hit.page.key)) return <CategoryView page={hit.page} mode={hit.page.key} site={site} />;
  return <PageView page={hit.page} />;
}
