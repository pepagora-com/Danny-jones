'use client';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '@/lib/client';

export const AdminContext = createContext(null);
export const useAdmin = () => useContext(AdminContext);

/** Load a list or a record; `again` reads it anew. */
export function useLoad(path) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const again = useCallback(async () => {
    if (!path) return;
    try {
      setData(await api('/admin' + path));
      setError('');
    } catch (e) {
      setError(e.message);
    }
  }, [path]);
  useEffect(() => {
    let on = true;
    if (path)
      api('/admin' + path).then((d) => on && (setData(d), setError(''))).catch((e) => on && setError(e.message));
    return () => {
      on = false;
    };
  }, [path]);
  return { data, setData, error, again };
}

export const Head = ({ title, children }) => <div className="a-head"><h1>{title}</h1><div className="tools">{children}</div></div>;
export const Wait = ({ error }) => <p className={error ? 'note bad' : 'note'} role="status">{error || 'Loading'}</p>;

const TONE = {
  received: 'wait', paid: 'go', approved: 'go', queued: 'go', making: 'go', quality: 'go', packing: 'go', ready: 'go', shipped: 'go', delivered: 'ok', cancelled: 'bad', refunded: '',
  pending: 'wait', failed: 'bad', 'partly-refunded': 'wait', asked: 'wait', declined: '', replaced: 'ok', shown: 'ok', waiting: 'wait', hidden: '', sent: 'ok', logged: '',
};
export const Chip = ({ s, children }) => <span className={`chip ${TONE[s] || ''}`}>{children || s}</span>;
export const PAY = { pending: 'Not paid', paid: 'Paid', failed: 'Failed', 'partly-refunded': 'Partly refunded', refunded: 'Refunded' };
export const METHOD = { razorpay: 'Razorpay', cod: 'Cash on delivery', test: 'Test', manual: 'Bank or UPI' };

export const Pager = ({ data, onPage }) =>
  data.pages > 1 ? (
    <div className="pager">
      <button type="button" className="btn line" disabled={data.page <= 1} onClick={() => onPage(data.page - 1)}>Before</button>
      <span>Page {data.page} of {data.pages}, {data.total} in total</span>
      <button type="button" className="btn line" disabled={data.page >= data.pages} onClick={() => onPage(data.page + 1)}>Next</button>
    </div>
  ) : null;

const send = (path, file) => {
  const body = new FormData();
  body.append('file', file);
  return api(path, { body });
};
/** Send a picture to the shop's folder: { url, width, height }. */
export const sendPicture = (file) => send('/admin/pictures', file);
export const uploadPicture = async (file) => (await sendPicture(file)).url;
/** Send a 3D file: { url, triangles, meshes, size }. */
export const sendModel = (file) => send('/admin/models', file);
export function PictureInput({ onDone, label = 'Add a picture' }) {
  const { say } = useAdmin();
  const [busy, setBusy] = useState(false);
  return (
    <label className="btn line" style={{ cursor: 'pointer' }}>
      {busy ? 'Uploading' : label}
      <input type="file" accept="image/png,image/jpeg,image/webp,image/avif" className="vh" disabled={busy} onChange={async (e) => {
        const f = e.target.files[0];
        e.target.value = '';
        if (!f) return;
        setBusy(true);
        try { onDone(await uploadPicture(f)); } catch (x) { say(x.message, true); }
        setBusy(false);
      }} />
    </label>
  );
}
/** A number typed by hand: empty stays empty */
export const toNumber = (v) => (v === '' || v == null ? null : Number(v));
