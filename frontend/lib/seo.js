import { SITE } from './api';

export const abs = (path) => (/^https?:/.test(path) ? path : SITE + (path.startsWith('/') ? path : `/${path}`));
const noindex = process.env.NOINDEX === 'true';

/** Title, description, canonical address and sharing picture of a page. */
export function meta({ title, description, path, image, index = true, type = 'website' }) {
  const images = [{ url: abs(image || '/images/products/azor-0.webp'), width: 1200, height: 900 }];
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: abs(path) },
    robots: index && !noindex ? { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 } : { index: false, follow: true },
    openGraph: { title, description, url: abs(path), siteName: 'Danny & Jones', locale: 'en_IN', type, images },
    twitter: { card: 'summary_large_image', title, description, images: images.map((i) => i.url) },
  };
}

const clean = (o) => JSON.parse(JSON.stringify(o));
const org = { '@id': `${SITE}/#shop` };

/** The shop itself, with its delivery and return rules for all products. */
export function shopLd({ seller, returns, shipping }) {
  return clean({
    '@context': 'https://schema.org',
    '@type': ['OnlineStore', 'ShoeStore'],
    ...org,
    name: seller.name,
    url: SITE + '/',
    logo: abs('/icon-512.png'),
    image: abs('/images/products/azor-0.webp'),
    telephone: seller.phone || undefined,
    email: seller.email || undefined,
    vatID: seller.gstin || undefined,
    priceRange: '₹₹₹',
    address: { '@type': 'PostalAddress', streetAddress: seller.street || seller.address, addressLocality: seller.city, addressRegion: seller.state, postalCode: seller.pin, addressCountry: 'IN' },
    areaServed: 'IN',
    sameAs: [seller.insta, seller.facebook].filter(Boolean),
    hasMerchantReturnPolicy: returnLd(returns),
    currenciesAccepted: shipping?.length ? 'INR' : undefined,
  });
}
const returnLd = (returns) =>
  returns?.on
    ? {
        '@type': 'MerchantReturnPolicy',
        applicableCountry: 'IN',
        returnPolicyCountry: 'IN',
        returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
        merchantReturnDays: returns.days,
        returnMethod: 'https://schema.org/ReturnByMail',
        merchantReturnLink: abs('/shipping-and-returns'),
      }
    : { '@type': 'MerchantReturnPolicy', applicableCountry: 'IN', returnPolicyCategory: 'https://schema.org/MerchantReturnNotPermitted' };

export const siteLd = (name) => ({
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  '@id': `${SITE}/#website`,
  url: SITE + '/',
  name,
  publisher: org,
});

export const crumbLd = (items) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, ...(path != null ? { item: abs(path || '/') } : {}) })),
});

export const listLd = (products) => ({
  '@context': 'https://schema.org',
  '@type': 'ItemList',
  itemListElement: products.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: abs(p.slug), name: p.h1 || p.name })),
});

export const faqLd = (qa) => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: qa.map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
});

/**
 * Product data for Google's merchant listings. Made to order pairs can be bought
 * at once, so they are InStock: Google does not know "MadeToOrder". The longer
 * wait is told through the delivery times instead.
 */
export function productLd(p, settings) {
  const url = abs(p.slug);
  const ship = settings.shipping?.[0];
  const lead = settings.lead?.custom || [0, 0];
  const custom = p.kind === 'custom';
  const offer = (price, link, available) => ({
    '@type': 'Offer',
    url: link,
    price: String(price),
    priceCurrency: 'INR',
    availability: `https://schema.org/${available ? 'InStock' : 'OutOfStock'}`,
    itemCondition: 'https://schema.org/NewCondition',
    seller: org,
    hasMerchantReturnPolicy: returnLd(settings.returns),
    shippingDetails: ship && {
      '@type': 'OfferShippingDetails',
      shippingRate: { '@type': 'MonetaryAmount', value: ship.fee, currency: 'INR' },
      shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'IN' },
      deliveryTime: {
        '@type': 'ShippingDeliveryTime',
        handlingTime: { '@type': 'QuantitativeValue', minValue: custom ? lead[0] : 0, maxValue: custom ? lead[1] : 2, unitCode: 'DAY' },
        transitTime: { '@type': 'QuantitativeValue', minValue: ship.days[0], maxValue: ship.days[1], unitCode: 'DAY' },
      },
    },
  });
  const shared = {
    description: p.seo?.description || p.description || p.line,
    brand: { '@type': 'Brand', name: settings.seller.name },
    category: p.category?.name,
    ...(p.rating?.count
      ? {
          aggregateRating: { '@type': 'AggregateRating', ratingValue: p.rating.average, reviewCount: p.rating.count },
          review: p.reviews.slice(0, 5).map((r) => ({ '@type': 'Review', author: { '@type': 'Person', name: r.name }, datePublished: String(r.at).slice(0, 10), reviewBody: r.text, reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5 } })),
        }
      : {}),
  };
  const images = p.images.map((i) => abs(i.url));
  const looks = custom ? p.looks.filter((l) => !l.plain) : [];
  if (!looks.length)
    return clean({
      '@context': 'https://schema.org', '@type': 'Product', '@id': `${url}#product`, name: p.seo?.h1 || p.name, sku: p.sku, gtin: p.gtin || undefined, color: p.colour || undefined, material: p.material || undefined,
      image: images, url, ...shared, offers: offer(custom ? p.lookPrices[p.firstLook] : p.price, url, custom || p.stock.length > 0),
    });
  return clean({
    '@context': 'https://schema.org',
    '@type': 'ProductGroup',
    '@id': `${url}#product`,
    productGroupID: p.sku,
    name: p.seo?.h1 || p.name,
    url,
    image: images,
    audience: { '@type': 'PeopleAudience', suggestedGender: 'male', suggestedMinAge: 13 },
    variesBy: ['https://schema.org/color'],
    ...shared,
    hasVariant: looks.map((l) => ({
      '@type': 'Product',
      sku: `${p.sku}-${l.index}`,
      name: `${p.name}, ${l.name}`,
      description: shared.description,
      color: l.name,
      image: l.index === p.firstLook ? images : [abs(l.image)],
      offers: offer(p.lookPrices[l.index], `${url}?look=${l.index}`, true),
    })),
  });
}

/** Questions every shoe page answers, with the real price and days. */
export function commonQuestions(p, price) {
  const [a, b] = p.delivery.custom.days;
  if (p.kind !== 'custom') return [];
  if (p.type === 'belts')
    return [
      { q: 'How long does a custom belt take?', a: `Your belt reaches you in ${a} to ${b} days, because we cut and stitch it after you order.` },
      { q: 'How much does a custom leather belt cost?', a: `It starts at ${price}, GST included. The price changes on screen as you choose the buckle, the leather and extras.` },
      { q: 'How do I find my size?', a: 'Take a belt that fits you and measure from the buckle end of the leather to the hole you use. Sizes run from 28 to 46 inch.' },
    ];
  return [
    { q: 'How long does a custom pair take?', a: `Your pair reaches you in ${a} to ${b} days, because we cut and stitch it after you order.` },
    { q: 'How much does a custom pair cost?', a: `It starts at ${price}, GST included. The price changes on screen as you choose materials and extras.` },
    { q: 'How do I find my size?', a: 'Sizes run from UK 6 to UK 12 in half sizes and three widths. Measure the length of your foot and check it against the size guide on this page.' },
  ];
}
