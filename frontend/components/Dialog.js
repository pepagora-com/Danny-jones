'use client';
import { useEffect, useRef } from 'react';
import Icon from './icons';
/** The browser's own dialog: keeps the focus inside and closes with Escape. */
export default function Dialog({ title, open, onClose, children, className }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className={className} aria-label={title} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      {open ? (
        <>
          <div className="dlg-head"><h2>{title}</h2><button type="button" className="ico" onClick={onClose}><Icon name="close" /><span className="vh">Close</span></button></div>
          <div className="dlg-body">{children}</div>
        </>
      ) : null}
    </dialog>
  );
}
