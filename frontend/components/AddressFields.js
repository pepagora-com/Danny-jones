'use client';
import Field from './Field';
export default function AddressFields({ value, onChange, errors = {}, states, prefix = '', name = true }) {
  const f = (key, label, more = {}) => <Field label={label} name={prefix + key} value={value[key] || ''} onChange={(e) => onChange({ ...value, [key]: e.target.value })} error={errors[prefix + key]} {...more} />;
  return (
    <>
      {name ? f('name', 'Name on the parcel, if it is another person', { autoComplete: 'name' }) : null}
      {f('line1', 'House number and street', { autoComplete: 'address-line1', required: true })}
      {f('line2', 'Area or landmark, if needed', { autoComplete: 'address-line2' })}
      <div className="two">
        {f('pin', 'PIN code', { autoComplete: 'postal-code', inputMode: 'numeric', maxLength: 6, required: true })}
        {f('city', 'City', { autoComplete: 'address-level2', required: true })}
      </div>
      {f('state', 'State', { as: 'select', autoComplete: 'address-level1', required: true, children: [<option key="" value="">Choose</option>, ...states.map((s) => <option key={s}>{s}</option>)] })}
    </>
  );
}
