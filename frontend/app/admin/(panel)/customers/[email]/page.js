import Customer from '@/components/admin/Customer';
export default async function Page({ params }) {
  const { email } = await params;
  return <Customer email={decodeURIComponent(email)} />;
}
