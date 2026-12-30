import './admin.css';
export const dynamic = 'force-dynamic'; // for the nonce of proxy.js
export const metadata = { title: { absolute: 'Admin | Danny & Jones' }, robots: { index: false, follow: false } };
export default function AdminLayout({ children }) {
  return <div className="adm">{children}</div>;
}
