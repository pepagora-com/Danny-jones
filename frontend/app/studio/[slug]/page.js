import { notFound } from 'next/navigation';
import { getDesigner, getOptions, getSite } from '@/lib/api';
import { shopifyVisit } from '@/lib/shopify';
import { meta } from '@/lib/seo';
import BagProvider from '@/components/Bag';
import Studio from '@/components/Studio';
import './studio.css';
import '@fontsource/cinzel/latin-600.css';
import '@fontsource/courier-prime/latin-400.css';
import '@fontsource/oswald/latin-600.css';
import '@fontsource/pinyon-script/latin-400.css';
import '@fontsource/playfair-display/latin-600.css';

/** The designer is a tool, not a landing page: search engines get the product page instead. */
export async function generateMetadata({ params }) {
  const { slug } = await params;
  const data = await getDesigner(slug);
  if (!data) return {};
  return { ...meta({ title: `Design your ${data.product.nick || data.product.name} in 3D | Danny & Jones`, description: `Choose the colour, material and pattern of every part of the ${data.product.name}.`, path: `/${slug}`, image: data.product.looks[0]?.image, index: false }) };
}

export default async function StudioPage({ params, searchParams }) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const one = (v) => (typeof v === 'string' ? v : '');
  const [data, options, site] = await Promise.all([getDesigner(slug, one(query.featured)), getOptions(), getSite()]);
  if (!data) notFound();
  return (
    <BagProvider>
      <Studio shopify={shopifyVisit(query, process.env.SHOPIFY_STORE)} data={data} chart={options.sizes} widthFees={site.settings} start={{ look: Number(one(query.look)) || 0, code: one(query.design), named: 'look' in query }} />
    </BagProvider>
  );
}
