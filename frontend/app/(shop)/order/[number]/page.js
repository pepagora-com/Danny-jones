import OrderView from '@/components/OrderView';
import { getOptions, getSite } from '@/lib/api';

export const dynamic = 'force-dynamic'; // for the nonce of proxy.js
export const metadata = { title: { absolute: 'Your order | Danny & Jones' }, robots: { index: false }, referrer: 'no-referrer' };

export default async function OrderPage({ params }) {
  const [{ number }, options, site] = await Promise.all([params, getOptions(), getSite()]);
  return <OrderView number={number} options={options} settings={site.settings} words={site.content.order} />;
}
