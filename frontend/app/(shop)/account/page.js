import AccountView from '@/components/AccountView';
import { getOptions, getSite } from '@/lib/api';

export const dynamic = 'force-dynamic'; // for the nonce of proxy.js
export const metadata = { title: { absolute: 'Your account | Danny & Jones' }, robots: { index: false, follow: true } };

export default async function AccountPage() {
  const [options, site] = await Promise.all([getOptions(), getSite()]);
  return <AccountView options={options} settings={site.settings} slugs={site.slugs} words={site.content.order} />;
}
