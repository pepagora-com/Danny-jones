'use client';
import { useId } from 'react';
/** A labelled input with its error under it. */
export default function Field({ label, error, hint, as: As = 'input', className = '', children, ...rest }) {
  const id = useId();
  return (
    <div className={`field ${className}`}>
      <label htmlFor={id}>{label}</label>
      <As id={id} aria-invalid={error ? true : undefined} aria-describedby={error || hint ? `${id}-d` : undefined} {...rest}>{children}</As>
      {error || hint ? <p id={`${id}-d`} className={error ? 'err' : 'hint'}>{error || hint}</p> : null}
    </div>
  );
}
