'use client';
import { useEffect, useRef } from 'react';

/** Read the key of an email link once and take it out of the address, so it is not kept in the history. */
export function takeKey() {
  const key = new URLSearchParams(location.hash.slice(1)).get('key') || new URLSearchParams(location.search).get('key') || '';
  if (key) history.replaceState(history.state, '', location.pathname);
  return key;
}
export default function useLinkKey() {
  const key = useRef('');
  useEffect(() => { key.current ||= takeKey(); }, []);
  return key;
}
