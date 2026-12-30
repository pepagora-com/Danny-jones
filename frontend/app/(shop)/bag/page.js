import BagView from '@/components/BagView';
import { getOptions, getSite } from '@/lib/api';

export const metadata = { title: { absolute: 'Your bag | Danny & Jones' }, robots: { index: false, follow: true } };

export default async function BagPage() {
  const [options, site] = await Promise.all([getOptions(), getSite()]);
  return <BagView options={options} settings={site.settings} slugs={site.slugs} words={site.content.order} />;
}
