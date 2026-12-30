import JsonLd from './JsonLd';
import { faqLd } from '@/lib/seo';
export default function Questions({ items, title = 'Good to know' }) {
  if (!items?.length) return null;
  return (
    <div className="qa">
      <h2>{title}</h2>
      {items.map(({ q, a }) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
      <JsonLd data={faqLd(items)} />
    </div>
  );
}
