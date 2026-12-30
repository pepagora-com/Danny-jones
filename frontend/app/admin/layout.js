import './admin.css';
export const metadata = { title: { absolute: 'Admin | Danny & Jones' }, robots: { index: false, follow: false } };
export default function AdminLayout({ children }) {
  return <div className="adm">{children}</div>;
}
