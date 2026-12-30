import { day, money } from '@/lib/format';
export default function Totals({ totals: t, coupon, eta, delivery, children }) {
  return (
    <dl>
      <div><dt>Subtotal</dt><dd>{money(t.sub)}</dd></div>
      {t.discount ? <div><dt>Discount{coupon?.code ? `, ${coupon.code}` : ''}</dt><dd>−{money(t.discount)}</dd></div> : null}
      <div><dt>{delivery?.name || 'Delivery'}</dt><dd>{t.shipping ? money(t.shipping) : 'Free'}</dd></div>
      {t.inclusive ? null : <div><dt>GST</dt><dd>{money(t.tax)}</dd></div>}
      {children}
      <div className="total"><dt>Total</dt><dd>{money(t.total)}</dd></div>
      {t.inclusive ? <div className="small-text"><dt>Includes GST</dt><dd>{money(t.tax)}</dd></div> : null}
      {eta ? <div className="small-text"><dt>Expected</dt><dd>{day(eta.from)} to {day(eta.to)}</dd></div> : null}
    </dl>
  );
}
