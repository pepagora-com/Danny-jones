'use client';
import { useLoad, Wait } from './ui';
import { code128, inWords } from '@/lib/words';
import { day } from '@/lib/format';

const amount = (n) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const Place = ({ a }) => <>{a.name}<br />{a.line1}{a.line2 ? <><br />{a.line2}</> : null}<br />{a.city} {a.pin}<br />{a.state}</>;

function Invoice({ o, seller }) {
  const t = o.totals;
  const bill = o.billTo?.line1 ? { ...o.billTo, name: o.billTo.name || o.customer.name } : o.shipTo;
  const local = t.igst === 0;
  const shipTax = t.inclusive ? t.shipping - t.shipping / (1 + t.shippingTaxRate / 100) : (t.shipping * t.shippingTaxRate) / 100;
  const shipNet = t.inclusive ? t.shipping - shipTax : t.shipping;
  const taxable = o.items.reduce((s, i) => s + i.taxable, 0) + shipNet;
  return (
    <article className="paper">
      <h1>Tax invoice</h1>
      <p className="center"><b>{seller.name}</b><br />{seller.address}<br />{seller.gstin ? `GSTIN ${seller.gstin}` : 'GSTIN not set'}{seller.phone ? `, phone ${seller.phone}` : ''}</p>
      <div className="halves">
        <p><b>Bill to</b><br /><Place a={bill} />{o.billTo?.gstin ? <><br />GSTIN {o.billTo.gstin}</> : null}</p>
        <p><b>Invoice {o.invoice?.number}</b><br />Date {day(o.invoice?.date)}<br />Order {o.number}, {day(o.createdAt)}<br />Place of supply: {o.shipTo.state}<br />{o.billTo?.line1 ? <>Delivered to: {o.shipTo.name}, {o.shipTo.city}</> : null}</p>
      </div>
      <table>
        <thead><tr><th>Item</th><th>HSN</th><th className="r">Qty</th><th className="r">Taxable value</th><th className="r">GST %</th><th className="r">GST</th><th className="r">Amount</th></tr></thead>
        <tbody>
          {o.items.map((i) => <tr key={i._id}><td>{i.name}, {i.option}<br />{i.sizeText}</td><td>{i.hsn}</td><td className="r">{i.qty}</td><td className="r">{amount(i.taxable)}</td><td className="r">{i.taxRate}</td><td className="r">{amount(i.tax)}</td><td className="r">{amount(i.taxable + i.tax)}</td></tr>)}
          {t.shipping ? <tr><td>{o.delivery.name}</td><td /><td /><td className="r">{amount(shipNet)}</td><td className="r">{t.shippingTaxRate}</td><td className="r">{amount(shipTax)}</td><td className="r">{amount(shipNet + shipTax)}</td></tr> : null}
        </tbody>
      </table>
      {t.discount ? <p>The values above include a discount of {amount(t.discount)}{o.coupon?.code ? ` (${o.coupon.code})` : ''}.</p> : null}
      <table>
        <tbody>
          <tr><td>Taxable value</td><td className="r">{amount(taxable)}</td></tr>
          {local ? <><tr><td>CGST</td><td className="r">{amount(t.cgst)}</td></tr><tr><td>SGST</td><td className="r">{amount(t.sgst)}</td></tr></> : <tr><td>IGST</td><td className="r">{amount(t.igst)}</td></tr>}
          <tr><td>Rounding</td><td className="r">{amount(t.total - taxable - t.tax)}</td></tr>
          <tr><th>Total in rupees</th><th className="r">{amount(t.total)}</th></tr>
        </tbody>
      </table>
      <p style={{ marginTop: 10 }}>{inWords(t.total)}. {o.payment.status === 'pending' ? 'To be paid on delivery.' : `Paid ${day(o.payment.paidAt)}.`} Reverse charge: no.</p>
      <p style={{ marginTop: 48, textAlign: 'right' }}>For {seller.name}<br /><br /><br />Authorised signatory</p>
    </article>
  );
}

function Label({ o, seller }) {
  const code = code128(o.shipment?.tracking || o.number);
  return (
    <article className="paper label">
      <h1>{o.shipment?.courier}</h1>
      <svg viewBox={`0 0 ${code.width} 50`} width="100%" height="70" preserveAspectRatio="none" role="img" aria-label="Barcode">{code.bars.map(([x, w]) => <rect key={x} x={x} y="0" width={w} height="50" />)}</svg>
      <p className="center">{o.shipment?.tracking || o.number}</p>
      <h2>To</h2>
      <p style={{ fontSize: 18 }}><b><Place a={o.shipTo} /></b><br />Phone {o.shipTo.phone || o.customer.phone}</p>
      <h2>From</h2>
      <p>{seller.name}, {seller.address}. {seller.phone}</p>
      <p>Order {o.number}. {o.shipment?.boxes || 1} {o.shipment?.boxes > 1 ? 'boxes' : 'box'}{o.shipment?.weight ? `, ${o.shipment.weight} kg` : ''}</p>
      {o.payment.method === 'cod' && o.payment.status === 'pending' && o.totals ? <h1>Cash on delivery: ₹{amount(o.totals.total)}</h1> : <p><b>Prepaid</b></p>}
    </article>
  );
}

function Sheets({ data }) {
  return data.items.map((i, n) => {
    const s = i.sheet;
    return (
      <article key={i.id} className={`paper sheet ${n ? 'page-break' : ''}`}>
        <h1>Design sheet {data.number}, item {n + 1} of {data.items.length}</h1>
        <p className="center">Ordered {day(data.at)}. Promised for {day(data.eta.to)}.{i.fromStock ? ' Take this pair from the shelf.' : ''}</p>
        <div className="halves">
          <div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={i.image} alt="" />
          </div>
          <p><b style={{ fontSize: 20 }}>{s ? s.size.text : i.sizeText}</b><br />{s?.size.sub}<br /><br /><b>{i.name}</b>, {i.sku}<br />{i.option}<br />Quantity: {i.qty}<br />{s?.pair}{i.note ? <><br /><br /><b>Note: {i.note}</b></> : null}</p>
        </div>
        {s ? (
          <>
            <table>
              <tbody>
                {Object.values(s.build).map((b) => <tr key={b.label}><th>{b.label}</th><td>{b.value}</td></tr>)}
                {s.outsole ? <tr><th>Outsole</th><td>{s.outsole}</td></tr> : null}
                {s.midsole ? <tr><th>Midsole</th><td>{s.midsole}</td></tr> : null}
                {s.finishes.hand_burnish ? <tr><th>Hand burnish</th><td>{s.finishes.hand_burnish.strength}, <span className="sw" style={{ background: s.finishes.hand_burnish.colour }} />{s.finishes.hand_burnish.colour}</td></tr> : null}
                {s.finishes.dress ? <tr><th>Toe polish</th><td>{s.finishes.toe_polish ? 'Yes' : 'No'}</td></tr> : null}
              </tbody>
            </table>
            {s.personalisation.length ? (
              <>
                <h2>Personalisation</h2>
                <table><thead><tr><th>What</th><th>Text</th><th>Where</th><th>Lettering</th><th>Made as</th><th>Colour</th></tr></thead>
                  <tbody>{s.personalisation.map((p, k) => <tr key={k}><td>{p.type}</td><td><b>{p.text}</b>{p.file ? <a href={p.file}>Picture</a> : null}</td><td>{p.position}, {p.shoe.toLowerCase()}</td><td>{p.typeface}</td><td>{p.method}</td><td>{p.colour ? <><span className="sw" style={{ background: p.colour }} />{p.colour}</> : null}</td></tr>)}</tbody></table>
              </>
            ) : null}
            <h2>Parts</h2>
            <table><thead><tr><th>No.</th><th>Part</th><th>Material</th><th>Colour</th><th>Pattern or fade</th></tr></thead>
              <tbody>{s.components.map((c) => <tr key={c.no}><td>{c.no}</td><td>{c.changed ? <b>{c.component}</b> : c.component}</td><td>{c.material}{c.grain ? `, ${c.grain.toLowerCase()}` : ''}</td><td><span className="sw" style={{ background: c.colour.hex }} />{c.colour.name}, {c.colour.hex}</td><td>{c.pattern ? <>{c.pattern.type}{c.pattern.colours.length ? `, ${c.pattern.colours.join(' ')}` : ''}{c.pattern.file ? <> <a href={c.pattern.file}>Picture</a></> : null}</> : c.gradient ? `Fade to ${c.gradient.to}` : ''}</td></tr>)}</tbody></table>
            <p>Parts in bold differ from the starting look.</p>
          </>
        ) : null}
      </article>
    );
  });
}

export default function Print({ number, what }) {
  const { data, error } = useLoad(`/orders/${number}${what === 'sheet' ? '/sheet' : ''}`);
  if (!data) return <Wait error={error} />;
  return (
    <>
      <div className="print-bar"><button type="button" className="btn" onClick={() => print()}>Print or save as PDF</button></div>
      {what === 'sheet' ? <Sheets data={data} /> : what === 'label' ? <Label o={data.order} seller={data.seller} /> : data.order.invoice?.number && data.order.totals ? <Invoice o={data.order} seller={data.seller} /> : <p className="paper">There is no invoice for this order yet.</p>}
    </>
  );
}
