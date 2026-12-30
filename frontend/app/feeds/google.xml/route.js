import { getFeed, SITE } from '@/lib/api';
export const revalidate = 3600;
const x = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);
const KIND = { belts: ['169', 'Apparel & Accessories > Clothing Accessories > Belts'] };

/** Product feed for Google Merchant Center: add this address there as a scheduled fetch. */
export async function GET() {
  const { rows, seller, shipping } = await getFeed();
  const items = rows
    .map((r) => {
      const url = `${SITE}/${r.slug}${r.look != null ? `?look=${r.look}` : ''}`;
      const wear = r.look != null;
      const tags = {
        id: r.id, title: r.title.slice(0, 150), description: r.description, link: url, image_link: SITE + r.image,
        availability: r.available ? 'in_stock' : 'out_of_stock', price: `${(r.comparePrice || r.price).toFixed(2)} INR`, ...(r.comparePrice ? { sale_price: `${r.price.toFixed(2)} INR` } : {}),
        condition: 'new', brand: r.brand, ...(r.gtin ? { gtin: r.gtin } : { mpn: r.id }), product_type: r.category,
        ...(wear ? { google_product_category: KIND[r.type]?.[0] || '187', item_group_id: r.group, gender: 'male', age_group: 'adult', color: r.colour, material: r.material, size: `${r.sizes[0]}-${r.sizes.at(-1)}`, size_system: 'UK' } : { color: r.colour, material: r.material }),
      };
      const ship = shipping.map((s) => `<g:shipping><g:country>IN</g:country><g:service>${x(s.name)}</g:service><g:price>${Number(s.fee).toFixed(2)} INR</g:price></g:shipping>`).join('');
      return `<item>${Object.entries(tags).filter(([, v]) => v).map(([k, v]) => `<g:${k}>${x(v)}</g:${k}>`).join('')}${ship}</item>`;
    })
    .join('\n');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>${x(seller.name)}</title><link>${SITE}/</link><description>Custom shoes for men</description>\n${items}\n</channel></rss>`, { headers: { 'content-type': 'application/xml; charset=utf-8' } });
}
