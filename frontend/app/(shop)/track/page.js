import TrackView from '@/components/TrackView';
import { getOptions, getSite } from '@/lib/api';

export const dynamic = 'force-dynamic'; // for the nonce of proxy.js
export const metadata = { title: { absolute: 'Track an order | Danny & Jones' }, robots: { index: false, follow: true } };

export default async function TrackPage() {
  const [options, site] = await Promise.all([getOptions(), getSite()]);
  return <TrackView options={options} settings={site.settings} slugs={site.slugs} words={site.content.order} />;
}
