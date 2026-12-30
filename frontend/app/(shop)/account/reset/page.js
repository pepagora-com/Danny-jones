import ResetView from '@/components/ResetView';
export const dynamic = 'force-dynamic'; // for the nonce of proxy.js
export const metadata = { title: { absolute: 'New password | Danny & Jones' }, robots: { index: false }, referrer: 'no-referrer' };
export default function ResetPage() {
  return <ResetView />;
}
