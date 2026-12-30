import 'server-only';
import { cache } from 'react';

const API = process.env.API_URL || 'http://127.0.0.1:4000';
export const SITE = (process.env.SITE_URL || 'http://localhost:3000').replace(/\/+$/, '');

/**
 * Read from the API on the server. Answers are kept until the admin changes
 * something (see app/internal/revalidate) or an hour has passed.
 */
async function read(path, tags) {
  const res = await fetch(`${API}/api/catalog${path}`, { next: { tags, revalidate: 3600 } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`API ${path}: ${res.status}`);
  return res.json();
}

export const getSite = cache(() => read('/site', ['site']));
export const getHome = cache(() => read('/home', ['catalog']));
export const resolve = cache((slug) => read(`/resolve/${encodeURIComponent(slug)}`, ['catalog', 'site']));
export const getProducts = cache((query = '') => read(`/products?${query}`, ['catalog']));
export const getSitemap = () => read('/sitemap', ['catalog', 'site']);
export const getFeed = () => read('/feed', ['catalog', 'site']);
export const getOptions = cache(() => read('/options', ['site']));
export const getDesigner = cache((slug, featured) =>
  read(`/designer/${encodeURIComponent(slug)}${featured ? `?featured=${encodeURIComponent(featured)}` : ''}`, ['catalog', 'site']),
);
