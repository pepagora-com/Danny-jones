import { SITE } from '@/lib/api';
export default function robots() {
  if (process.env.NOINDEX === 'true') return { rules: { userAgent: '*', disallow: '/' } };
  // Private pages carry a noindex tag. They are not blocked here: a crawler must be able to read that tag
  return { rules: { userAgent: '*', allow: ['/', '/api/catalog/'], disallow: ['/api/', '/internal/'] }, sitemap: `${SITE}/sitemap.xml` };
}
