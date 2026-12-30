import { getSitemap, SITE } from '@/lib/api';
export const revalidate = 3600;
const row = (slug, updatedAt, more) => ({ url: slug ? `${SITE}/${slug}` : `${SITE}/`, lastModified: updatedAt, ...more });
export default async function sitemap() {
  const map = await getSitemap();
  return [
    ...map.pages.map((p) => row(p.slug, p.updatedAt)),
    ...map.categories.map((c) => row(c.slug, c.updatedAt)),
    ...map.products.map((p) => row(p.slug, p.updatedAt, { images: p.images.map((i) => SITE + i) })),
  ];
}
