import ConfirmView from '@/components/ConfirmView';
export const dynamic = 'force-dynamic';
export const metadata = { title: { absolute: 'Confirm your email | Danny & Jones' }, robots: { index: false }, referrer: 'no-referrer' };
export default function ConfirmPage() {
  return <ConfirmView />;
}
