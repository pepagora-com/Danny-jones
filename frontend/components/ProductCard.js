import Link from 'next/link';
import Picture from './Picture';
import { money } from '@/lib/format';

/** plain: the undecorated shoe, as a start for an own design. look: one finished look. */
export default function ProductCard({ product: p, plain, look, price, priority, heading: H = 'h3' }) {
  const chosen = look != null ? p.looks.find((l) => l.index === look) : null;
  const image = chosen?.image || (plain && p.plainImage) || p.image;
  const href = `/${p.slug}${chosen ? `?look=${chosen.index}` : ''}`;
  return (
    <article className="card">
      <Link href={href} className="card-link" prefetch={false}>
        <Picture src={image} alt={(chosen || (plain && p.looks.find((l) => l.plain)) || p.looks.find((l) => l.image === image))?.alt || `${p.h1 || p.name}${chosen ? `, ${chosen.name}` : ''}`} priority={priority} sizes="(max-width: 700px) 50vw, (max-width: 1100px) 33vw, 310px" />
        <span className="card-row">
          <H className="card-name">{chosen ? p.short || p.name : p.nick || p.name}</H>
          <span className="card-price">{p.comparePrice ? <s>{money(p.comparePrice)}</s> : null} {money(price ?? p.price)}</span>
        </span>
        <span className="card-note">{chosen ? chosen.name : p.line}</span>
        {p.fresh ? <span className="tag">New</span> : null}
      </Link>
    </article>
  );
}
