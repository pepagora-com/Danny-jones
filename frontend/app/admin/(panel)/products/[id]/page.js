import Product from '@/components/admin/Product';
export default async function Page({ params }) {
  const { id } = await params;
  return <Product id={id} />;
}
