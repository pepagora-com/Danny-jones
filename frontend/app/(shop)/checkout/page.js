import CheckoutView from '@/components/CheckoutView';
import { getOptions, getSite } from '@/lib/api';

export const dynamic = 'force-dynamic'; // for the nonce of proxy.js
export const metadata = { title: { absolute: 'Checkout | Danny & Jones' }, robots: { index: false, follow: true } };

export default async function CheckoutPage() {
  const [options, site] = await Promise.all([getOptions(), getSite()]);
  return <CheckoutView options={options} settings={site.settings} slugs={site.slugs} words={site.content.order} />;
}
