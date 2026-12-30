import Order from '@/components/admin/Order';
export default async function Page({ params }) {
  const { number } = await params;
  return <Order number={number} />;
}
