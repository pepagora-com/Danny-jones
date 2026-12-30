'use client';

export class ApiError extends Error {
  constructor(message, status, fields) {
    super(message);
    this.status = status;
    this.fields = fields || {};
  }
}

/** Call the API from the browser. Throws an ApiError with a message fit for the customer. */
export async function api(path, { method, body, signal } = {}) {
  let res;
  const form = body instanceof FormData;
  try {
    res = await fetch(`/api${path}`, {
      method: method || (body ? 'POST' : 'GET'),
      headers: body && !form ? { 'content-type': 'application/json' } : undefined,
      body: form ? body : body ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
      cache: 'no-store',
      signal,
    });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new ApiError('There is no connection right now. Check your internet and try again.', 0);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new ApiError(data?.error || (res.status === 429 ? 'Too many tries. Wait a few minutes.' : 'Something went wrong. Please try again.'), res.status, data?.fields);
  return data;
}

/** Tell Google Tag Manager or Analytics about a shop event, when one is set up. */
export function track(event, ecommerce) {
  if (window.gtag) window.gtag('event', event, ecommerce);
  else if (window.dataLayer) {
    window.dataLayer.push({ ecommerce: null });
    window.dataLayer.push({ event, ecommerce });
  }
}
