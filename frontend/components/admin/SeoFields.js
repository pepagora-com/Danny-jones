'use client';
import Field from '../Field';
/** Texts for search engines, with the length Google usually shows. */
export default function SeoFields({ value: s, onChange, address }) {
  const set = (k) => (e) => onChange({ ...s, [k]: e.target.value });
  const title = s.title || '';
  const text = s.description || '';
  return (
    <>
      <Field label="Title in Google" value={title} onChange={set('title')} maxLength={120} hint={`${title.length} characters. Up to about 60 are shown.`} />
      <Field label="Description in Google" as="textarea" value={text} onChange={set('description')} maxLength={320} hint={`${text.length} characters. Up to about 155 are shown.`} />
      <div className="note" aria-label="Preview"><span className="hint">{address}</span><br /><span style={{ color: '#1a0dab', fontSize: '1.0625rem' }}>{title.slice(0, 60)}{title.length > 60 ? ' ...' : ''}</span><br />{text.slice(0, 155)}{text.length > 155 ? ' ...' : ''}</div>
      <Field label="Heading of the page" value={s.h1 || ''} onChange={set('h1')} />
      <Field label="Main search words" value={s.keyword || ''} onChange={set('keyword')} hint="For you, to keep the page on one topic. Also used by the shop search." />
      <Field label="About" as="textarea" value={s.about || ''} onChange={set('about')} />
      <Field label="How to wear or choose" as="textarea" value={s.wear || ''} onChange={set('wear')} />
      <div className="stack">
        <h3>Questions and answers</h3>
        {(s.qa || []).map((x, i) => (
          <div key={i} className="stack" style={{ gap: 6 }}>
            <Field label={`Question ${i + 1}`} value={x.q} onChange={(e) => onChange({ ...s, qa: s.qa.map((y, n) => (n === i ? { ...y, q: e.target.value } : y)) })} />
            <Field label="Answer" as="textarea" value={x.a} onChange={(e) => onChange({ ...s, qa: s.qa.map((y, n) => (n === i ? { ...y, a: e.target.value } : y)) })} />
            <button type="button" className="link" style={{ justifySelf: 'start' }} onClick={() => onChange({ ...s, qa: s.qa.filter((_, n) => n !== i) })}>Remove</button>
          </div>
        ))}
        <button type="button" className="btn line" onClick={() => onChange({ ...s, qa: [...(s.qa || []), { q: '', a: '' }] })}>Add a question</button>
      </div>
      <label className="check"><input type="checkbox" checked={!!s.noindex} onChange={(e) => onChange({ ...s, noindex: e.target.checked })} />Keep this page out of search engines</label>
    </>
  );
}
