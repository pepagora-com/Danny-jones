import Print from '@/components/admin/Print';
export default async function Page({ params }) {
  const { number, what } = await params;
  return <Print number={number} what={what} />;
}
