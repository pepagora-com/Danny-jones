const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const two = (n) => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : ''));
const three = (n) => [n >= 100 ? ONES[Math.floor(n / 100)] + ' hundred' : '', two(n % 100)].filter(Boolean).join(' ');
/** Rupees in words, with lakh and crore. */
export function inWords(amount) {
  let n = Math.round(amount);
  if (!n) return 'Zero rupees only';
  const out = [];
  for (const [size, name] of [[1e7, 'crore'], [1e5, 'lakh'], [1e3, 'thousand']]) {
    if (n >= size) out.push(`${size === 1e7 && n / size >= 100 ? inWords(Math.floor(n / size)).replace(' rupees only', '').toLowerCase() : two(Math.floor(n / size))} ${name}`);
    n %= size;
  }
  if (n) out.push(three(n));
  const s = out.join(' ');
  return s[0].toUpperCase() + s.slice(1) + ' rupees only';
}

const C128 = '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112'.split(' ');
/** Bars of a Code 128 B barcode: [x, width] pairs and the full width. */
export function code128(text) {
  const values = [...text].map((c) => c.charCodeAt(0) - 32).filter((v) => v >= 0 && v < 95);
  const sum = values.reduce((t, v, i) => t + v * (i + 1), 104) % 103;
  let x = 10;
  const bars = [];
  for (const v of [104, ...values, sum, 106])
    [...C128[v]].forEach((w, i) => {
      if (i % 2 === 0) bars.push([x, +w]);
      x += +w;
    });
  return { bars, width: x + 10 };
}
