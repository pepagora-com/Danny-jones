/**
 * Design engine: the rules of the 3D shoe designer (parts, materials, sole tones,
 * looks) and the price of a design. Pure and synchronous, no DOM, no network.
 *
 * Shared by the API (authoritative price, workshop sheet) and the website (live
 * price in the designer). `backend/src/engine/design-engine.js` is the master copy;
 * `npm run sync:engine` in /frontend copies it over.
 *
 * Products, looks, materials and prices are NOT in this file. They come from
 * MongoDB through configure() and useProduct() at the bottom. The tables that
 * remain describe the 3D meshes and the choices the 3D viewer can draw.
 *
 * Carried over from the compiled bundle of the original test site, so helpers
 * nobody calls from outside keep short names.
 */
var GROUPS = [
  ['upper', 'Upper'],
  ['sole', 'Sole'],
  ['interior', 'Interior'],
  ['lacing', 'Lacing'],
  ['brand', 'Tongue and branding'],
  ['finish', 'Finishing details'],
];
var W = (e, t, o) => ({
  az: 180 - e,
  el: t,
  ...o,
});
var PARTS = {
  upper_body: ['Main upper body', 'upper', 'up', 1, W(30, 16)],
  toe_box: [
    'Toe box',
    'upper',
    'up',
    0.7,
    W(58, 26, {
      min: 0.6,
    }),
  ],
  vamp: ['Vamp', 'upper', 'up', 0.8, W(48, 34)],
  quarter: ['Quarter panel', 'upper', 'up', 0.8, W(8, 12)],
  medial_panel: [
    'Medial side panel',
    'upper',
    'up',
    0.6,
    W(168, 12, {
      half: !1,
    }),
  ],
  lateral_panel: ['Lateral side panel', 'upper', 'up', 0.6, W(12, 12)],
  eyestay: ['Eyestay', 'upper', 'ov', 0.5, W(38, 36)],
  heel_counter: ['Heel counter', 'upper', 'up', 0.5, W(-38, 14)],
  heel_tab: ['Heel tab', 'upper', 'ov', 0.3, W(-62, 20)],
  mudguard: ['Mudguard', 'upper', 'ov', 0.5, W(46, 18)],
  overlays: ['Overlays', 'upper', 'ov', 0.5, W(14, 14)],
  underlays: ['Underlays', 'upper', 'ov', 0.4, W(20, 14)],
  collar: ['Collar', 'upper', 'soft', 0.4, W(-18, 30)],
  ankle_support: [
    'Ankle support',
    'upper',
    'soft',
    0.3,
    W(-20, 34, {
      min: 0.5,
    }),
  ],
  outsole: ['Outsole', 'sole', 'out', 1, W(20, -40)],
  midsole: ['Midsole', 'sole', 'mid', 1, W(16, 4)],
  outsole_tread: ['Outsole tread', 'sole', 'out', 0.5, W(8, -62)],
  heel_outsole: ['Heel outsole', 'sole', 'out', 0.4, W(-28, -44)],
  forefoot_outsole: ['Forefoot outsole', 'sole', 'out', 0.4, W(36, -50)],
  arch: ['Arch section', 'sole', 'arch', 0.3, W(8, -44)],
  sidewall: ['Sidewall', 'sole', 'wall', 0.5, W(14, 2)],
  cushion_insert: [
    'Cushioning insert',
    'sole',
    'cush',
    0.5,
    W(24, 26, {
      ex: 1,
    }),
  ],
  heel_cushion: [
    'Heel cushioning',
    'sole',
    'cush',
    0.4,
    W(-24, 28, {
      ex: 1,
    }),
  ],
  forefoot_cushion: [
    'Forefoot cushioning',
    'sole',
    'cush',
    0.4,
    W(38, 28, {
      ex: 1,
    }),
  ],
  lining: [
    'Lining',
    'interior',
    'lin',
    0.5,
    W(-30, 52, {
      ex: 1,
    }),
  ],
  sock_liner: [
    'Sock liner',
    'interior',
    'lin',
    0.4,
    W(-8, 60, {
      ex: 1,
    }),
  ],
  insole: [
    'Insole',
    'interior',
    'ins',
    0.4,
    W(-8, 46, {
      ex: 1,
    }),
  ],
  footbed: [
    'Footbed',
    'interior',
    'foot',
    0.4,
    W(12, 34, {
      ex: 1,
    }),
  ],
  heel_padding: [
    'Internal heel padding',
    'interior',
    'lin',
    0.3,
    W(-50, 48, {
      ex: 1,
    }),
  ],
  tongue_padding: [
    'Tongue padding',
    'interior',
    'lin',
    0.3,
    W(-60, 40, {
      ex: 1,
    }),
  ],
  laces: ['Shoelaces', 'lacing', 'lace', 0.5, W(40, 38)],
  lace_tips: [
    'Lace tips',
    'lacing',
    'tip',
    0.2,
    W(28, 26, {
      min: 0.32,
    }),
  ],
  lace_loops: [
    'Lace loops',
    'lacing',
    'loop',
    0.2,
    W(34, 42, {
      min: 0.36,
    }),
  ],
  eyelets: [
    'Lace eyelets',
    'lacing',
    'metal',
    0.3,
    W(34, 44, {
      min: 0.4,
    }),
  ],
  lace_cage: ['Lace cage', 'lacing', 'cage', 0.4, W(22, 24)],
  lace_locks: [
    'Lace locks',
    'lacing',
    'metal',
    0.3,
    W(40, 40, {
      min: 0.36,
    }),
  ],
  tongue: ['Tongue body', 'brand', 'soft', 0.4, W(52, 42)],
  tongue_label: [
    'Tongue label',
    'brand',
    'label',
    0.2,
    W(78, 34, {
      min: 0.34,
    }),
  ],
  tongue_logo: [
    'Tongue logo',
    'brand',
    'logo',
    0.2,
    W(80, 34, {
      min: 0.32,
    }),
  ],
  heel_logo: [
    'Heel logo',
    'brand',
    'logo',
    0.2,
    W(-88, 14, {
      min: 0.34,
    }),
  ],
  side_logo: ['Side logo', 'brand', 'ov', 0.3, W(4, 10)],
  insole_logo: [
    'Insole logo',
    'brand',
    'logo',
    0.2,
    W(-20, 66, {
      min: 0.42,
    }),
  ],
  custom_text: ['Custom text', 'brand', 'text', 0, W(4, 10)],
  custom_initials: ['Custom initials', 'brand', 'text', 0, W(-88, 14)],
  emblem: [
    'Brand emblem',
    'brand',
    'emb',
    0.2,
    W(4, -64, {
      min: 0.4,
    }),
  ],
  stitching: [
    'Stitching',
    'finish',
    'thread',
    0.3,
    W(20, 20, {
      min: 0.5,
    }),
  ],
  reflective: ['Reflective details', 'finish', 'refl', 0.2, W(-20, 14)],
  mesh_sections: ['Mesh sections', 'finish', 'mesh', 0.4, W(20, 20)],
  perforations: [
    'Perforations',
    'finish',
    'perf',
    0.2,
    W(48, 38, {
      min: 0.42,
    }),
  ],
  tpu: ['TPU elements', 'finish', 'tpu', 0.3, W(-14, 10)],
  rubber: ['Rubber details', 'finish', 'rub', 0.2, W(60, 10)],
  metallic: [
    'Metallic accents',
    'finish',
    'metal',
    0.2,
    W(10, 24, {
      min: 0.4,
    }),
  ],
};
var SOLE =
  'outsole midsole outsole_tread heel_outsole forefoot_outsole arch sidewall cushion_insert heel_cushion forefoot_cushion rubber'.split(
    ' ',
  );
var INSIDE = 'sock_liner insole footbed heel_padding tongue_padding insole_logo emblem'.split(' ');
var FOLLOW = ['sock_liner', 'insole', 'heel_padding', 'tongue_padding'];
var TRAIL = {
  tongue_logo: ['read', 'tongue_label', 'tongue'],
  perforations: ['deep', 'toe_box', 'vamp', 'upper_body'],
  lace_tips: ['c', 'laces'],
  lace_loops: ['c', 'lace_tips', 'laces'],
  eyelets: ['all', 'lace_locks'],
  metallic: ['all', 'eyelets', 'lace_locks'],
  heel_logo: ['read', 'quarter', 'upper_body'],
  vamp: ['all', 'upper_body'],
  ankle_support: ['all', 'collar'],
};
var TRAIL_BY = {
  multi: {
    upper_body: ['all', 'quarter'],
  },
  chelsport: {
    underlays: ['all', 'upper_body'],
  },
  court: {
    underlays: ['all', 'lateral_panel'],
  },
  torino: {
    side_logo: ['read', 'lateral_panel'],
  },
  runner: {
    side_logo: ['read', 'quarter'],
  },
};
var OFFER = ['black', 'brown', 'tan'];
var TONES = {
  dress: {
    black: {
      W: '#151516',
      O: '#151516',
      H: '#1a1a1c',
      E: '#c9ccd1',
    },
    brown: {
      W: '#2a190f',
      O: '#3a2416',
      H: '#20150f',
      E: '#d9b98a',
    },
    tan: {
      W: '#b98247',
      O: '#b98247',
      H: '#1a1a1c',
      E: '#3a2416',
    },
  },
  slide: {
    black: {
      W: '#161617',
      V: '#141415',
      O: '#141415',
      G: '#1f1f22',
      E: '#c9ccd1',
    },
    brown: {
      W: '#3a2a1c',
      V: '#33241a',
      O: '#33241a',
      G: '#33241a',
      E: '#d9b98a',
    },
    tan: {
      W: '#bd8f5c',
      V: '#a97844',
      O: '#a97844',
      G: '#a97844',
      E: '#3a2416',
    },
  },
  sneaker: {
    white: {
      W: '#f3f1ea',
      V: '#f3f1ea',
      O: '#e6e3da',
      G: '#e6e3da',
      F: '#efe9dc',
      E: '#8b857a',
    },
    black: {
      W: '#1b1b1d',
      V: '#1b1b1d',
      O: '#161617',
      G: '#1f1f22',
      F: '#2a2b2e',
      E: '#c9ccd1',
    },
    brown: {
      W: '#4a2f1f',
      V: '#4a2f1f',
      O: '#3a2417',
      G: '#3a2417',
      F: '#5b3d29',
      E: '#d9b98a',
    },
    tan: {
      W: '#c99b6a',
      V: '#c99b6a',
      O: '#bd8957',
      G: '#bd8957',
      F: '#d8b083',
      E: '#3a2416',
    },
  },
};
var FIT = {
  up: [
    'leather',
    'synthetic',
    'suede',
    'nubuck',
    'patent',
    'canvas',
    'knit',
    'mesh',
    'knit_dense',
    'knit_fused',
    'recycled',
    'reflective',
  ],
  upd: ['leather', 'suede', 'nubuck', 'patent', 'synthetic', 'canvas'],
  ov: [
    'leather',
    'synthetic',
    'suede',
    'nubuck',
    'patent',
    'tpu',
    'canvas',
    'mesh',
    'recycled',
    'reflective',
  ],
  ovd: ['leather', 'suede', 'nubuck', 'patent', 'synthetic'],
  soft: ['leather', 'synthetic', 'suede', 'nubuck', 'knit', 'mesh', 'canvas', 'knit_dense', 'recycled'],
  softd: ['leather', 'suede', 'nubuck', 'patent'],
  lin: ['leather', 'synthetic', 'canvas', 'mesh', 'knit', 'recycled'],
  lind: ['leather', 'suede', 'canvas'],
  ins: ['leather', 'eva', 'recycled', 'canvas'],
  foot: ['eva', 'recycled', 'sole_leather'],
  out: ['rubber', 'tpu'],
  outd: ['sole_leather', 'rubber'],
  mid: ['eva', 'tpu', 'rubber'],
  midd: ['sole_leather', 'rubber'],
  wall: ['rubber', 'eva', 'tpu'],
  walld: ['sole_leather', 'rubber'],
  arch: ['tpu', 'rubber', 'eva'],
  archd: ['sole_leather', 'rubber'],
  cush: ['eva', 'tpu'],
  lace: ['cord', 'waxcord', 'recycled', 'leather', 'reflective'],
  tip: ['tpu', 'metal'],
  loop: ['canvas', 'leather', 'tpu', 'recycled', 'reflective'],
  cage: ['tpu', 'leather', 'synthetic', 'reflective'],
  metal: ['metal', 'tpu'],
  label: ['leather', 'synthetic', 'canvas', 'tpu', 'recycled', 'reflective'],
  logo: ['print', 'foil', 'stitch', 'emboss'],
  text: ['print', 'foil', 'stitch', 'emboss'],
  emb: ['tpu', 'metal', 'rubber'],
  thread: ['thread', 'waxcord', 'reflective'],
  refl: ['reflective'],
  mesh: ['mesh', 'knit', 'knit_dense', 'knit_fused', 'recycled'],
  perf: ['void'],
  tpu: ['tpu', 'rubber'],
  rub: ['rubber', 'tpu'],
  tassel: ['leather', 'suede', 'nubuck'],
  buckle: ['metal'],
  elast: ['canvas', 'knit', 'mesh'],
  loopd: ['canvas', 'leather', 'suede', 'nubuck', 'recycled'],
  edge: ['paint'],
  velcro: ['velcro'],
};
var MATERIALS = {};
var BUILD = {
  tone: [
    'Sole colour',
    [
      ['black', 'Black', 'Black sole and heel'],
      ['brown', 'Brown', 'Dark brown sole and heel'],
      ['tan', 'Tan', 'Natural tan sole and heel'],
      ['white', 'White', 'White rubber sole'],
    ],
  ],
  sole: [
    'Sole',
    [
      ['half', 'Rubber half sole', 'Leather sole with dotted rubber grip'],
      ['leather', 'Leather sole', 'Stitched channel, dressy'],
      ['studded', 'Studded rubber', 'Low studs for wet streets'],
      ['commando', 'Lugged rubber', 'Deep tread, thicker edge'],
    ],
  ],
  welt: [
    'Welt',
    [
      ['city', 'City', 'Slim, trimmed close'],
      ['country', 'Country', 'Wider, bolder stitch'],
      ['storm', 'Storm', 'Raised ridge keeps water out'],
    ],
  ],
  heel: [
    'Heel',
    [
      ['standard', 'Standard', 'Straight stacked block'],
      ['pitched', 'Pitched', 'Tapers towards the floor'],
    ],
  ],
  toe: [
    'Toe punching',
    [
      ['plain', 'Plain', 'No holes'],
      ['medallion', 'Medallion', 'Classic round pattern'],
      ['ampersand', 'Ampersand', 'The house & in punched dots'],
    ],
  ],
  clip: [
    'Metal clip',
    [
      ['turn', 'Turn lock', 'Plate with a turning bar, our own design'],
      ['plate', 'Slim plate', 'One polished plate, D & J engraved'],
      ['ring', 'Ring', 'The strap runs through an oval ring'],
      ['hook', 'Hook', 'A flat hook drops into a frame'],
      ['signature', 'Signature', 'D & J in metal on a leather plate', 'belts'],
      ['arc', 'Arc', 'A sculpted frame with a pin', 'belts'],
      ['knot', 'Knot', 'Two woven bands of metal', 'belts'],
      ['duo', 'Duo', 'Half metal, half leather', 'belts'],
      ['mono', 'Monogram', 'D and J, cast in metal', 'letters'],
    ],
  ],
  strap: [
    'Strap',
    [
      ['stitch', 'Stitched', 'A fine seam along both edges'],
      ['flat', 'Plain', 'Smooth leather, no seam'],
      ['padded', 'Raised', 'Soft and raised in the middle, with a seam'],
    ],
  ],
  trim: [
    'Loafer trim',
    [
      ['tassel', 'Tassels', 'Fringe, cord and tassels'],
      ['penny', 'Penny strap', 'Cut out strap'],
      ['bit', 'Metal bit', 'Snaffle bar'],
    ],
  ],
};
var PATTERNS = [
  ['none', 'None', 0],
  ['monogram', 'House ampersand', 1],
  ['camo', 'Camouflage', 3],
  ['digital', 'Digital camouflage', 3],
  ['carbon', 'Carbon fibre', 1],
  ['check', 'Checkerboard', 1],
  ['leopard', 'Leopard', 2],
  ['zebra', 'Zebra', 1],
  ['python', 'Python', 3],
  ['triangles', 'Triangles', 3],
  ['herringbone', 'Herringbone', 1],
  ['houndstooth', 'Houndstooth', 1],
  ['stripes', 'Stripes', 1],
  ['floral', 'Floral', 3],
  ['abstract', 'Abstract marble', 3],
  ['terrazzo', 'Terrazzo', 3],
  ['halftone', 'Dot fade', 1],
];
var PATTERN_GROUPS = [
  ['Camouflage', ['camo', 'digital']],
  ['Carbon and check', ['carbon', 'check', 'houndstooth', 'herringbone', 'stripes']],
  ['Animal', ['leopard', 'zebra', 'python']],
  ['Geometric', ['triangles', 'terrazzo']],
  ['Floral and abstract', ['floral', 'abstract']],
  ['Fades and house', ['halftone', 'monogram']],
];
var PALETTES = [
  [
    'Essentials',
    [
      ['Black', '#141414'],
      ['White', '#f6f5f1'],
      ['Grey', '#8b9097'],
      ['Red', '#c0211f'],
      ['Blue', '#1f4fa8'],
      ['Green', '#1f7a4a'],
      ['Yellow', '#f2c21a'],
      ['Orange', '#e8681a'],
      ['Purple', '#6a3fa0'],
      ['Pink', '#e78aa8'],
      ['Beige', '#d9c4a0'],
      ['Brown', '#6b3f22'],
      ['Metallic silver', '#c9ccd1', 'metal'],
      ['Metallic gold', '#d1a448', 'metal'],
    ],
  ],
  [
    'Leather house',
    [
      ['Tan', '#b06a34'],
      ['Cognac', '#9a4f22'],
      ['Chestnut', '#74391c'],
      ['Espresso', '#3a2115'],
      ['Oxblood', '#5a1518'],
      ['Burgundy', '#701c2b'],
      ['Midnight', '#16243f'],
      ['Forest', '#1f3a2c'],
      ['Olive', '#5a5a34'],
      ['Teal', '#0f5660'],
      ['Slate', '#4a525c'],
      ['Sand', '#cfb58b'],
      ['Porcelain', '#eee8dc'],
      ['Ink', '#0e1116'],
    ],
  ],
  [
    'Bright',
    [
      ['Signal red', '#e2231a'],
      ['Coral', '#ff6f59'],
      ['Tangerine', '#ff8a1f'],
      ['Lemon', '#ffe14d'],
      ['Lime', '#b5e61d'],
      ['Mint', '#7fe0bd'],
      ['Aqua', '#24c1d8'],
      ['Sky', '#7ab8f5'],
      ['Cobalt', '#1746d1'],
      ['Violet', '#8a4fff'],
      ['Magenta', '#d6249f'],
      ['Rose', '#ff9ebb'],
    ],
  ],
];
var FONTS = [
  ['block', 'Block'],
  ['serif', 'Classic serif'],
  ['roman', 'Roman capitals'],
  ['script', 'Script'],
  ['narrow', 'Condensed'],
  ['mono', 'Typewriter'],
];
var PLACES = {
  side_lat: [
    'Outer side',
    18,
    W(6, 10, {
      min: 0.45,
    }),
  ],
  side_med: [
    'Inner side',
    18,
    W(174, 10, {
      min: 0.45,
      half: !1,
    }),
  ],
  heel: [
    'Heel',
    6,
    W(-88, 14, {
      min: 0.34,
    }),
  ],
  toe: [
    'Toe',
    12,
    W(82, 34, {
      min: 0.4,
    }),
  ],
  sole_edge: [
    'Sole edge',
    16,
    W(4, 4, {
      min: 0.42,
    }),
  ],
  insole: [
    'Insole',
    16,
    W(-90, 52, {
      min: 0.66,
      half: !1,
      mix: 0.55,
    }),
  ],
  strap: [
    'On the strap',
    18,
    W(18, 9, {
      min: 0.4,
    }),
  ],
  strap_in: [
    'Inside the strap',
    18,
    W(0, 27, {
      min: 0.4,
      half: !1,
    }),
  ],
};
var VELC = [
  ['White', '#f2f3ef'],
  ['Beige', '#bcb17c'],
  ['Light grey', '#b5bdb4'],
  ['Light blue', '#8fd3d8'],
  ['Light yellow', '#f0e878'],
  ['Pink / lavender', '#e678b0'],
  ['Yellow', '#fdd63f'],
  ['Orange', '#ea5f38'],
  ['Red', '#c00a08'],
  ['Purple', '#5d3b96'],
  ['Blue', '#1062cf'],
  ['Green', '#0b714f'],
  ['Brown', '#6a3d22'],
  ['Black', '#111212'],
];
var CLIPC = [
  ['Gold', '#e6b673'],
  ['Silver', '#c9ccd1'],
  ['Black', '#1d1d20'],
];
var SPOTS = {
  outer: 'Outer side',
  inner: 'Inner side',
  heel: 'Heel',
  toe: 'Toe',
  top: 'Top',
  under: 'Under the sole',
  strap: 'On the strap',
  within: 'Inside the strap',
};
var placeText = (e, t) => {
  if (e.place !== 'free') return (PLACES[e.place] || ['Outer side'])[0];
  let o = e.at || {},
    s = SPOTS[o.side] || 'Placed by hand',
    a = `${e.mm ? `, ${e.mm[0]} \xD7 ${e.mm[1]} mm` : ''}${e.rot ? `, turned ${e.rot}\xB0` : ''}`;
  return o.mm != null
    ? t
      ? `${s}, ${Math.abs(o.mm) < 5 ? 'in the middle' : `${Math.abs(o.mm)} mm to the ${o.mm < 0 ? 'left' : 'right'} of the buckle`}, ${o.up} mm above the lower edge${a}`
      : s
    : !t || o.heel == null
      ? s
      : `${s}, ${o.heel} mm from the heel, ${o.up} mm above the ground${e.mm ? `, ${e.mm[0]} \xD7 ${e.mm[1]} mm` : ''}${e.rot ? `, turned ${e.rot}\xB0` : ''}`;
};
var VIEWS = [
  ['right', 'Outer side'],
  ['left', 'Inner side'],
  ['front', 'Front'],
  ['back', 'Back'],
  ['top', 'Top'],
  ['bottom', 'Bottom'],
  ['sole', 'Sole view'],
  ['quarter', 'Three quarter'],
  ['pair', 'Both shoes'],
];
var modelList = [];
var modelById = {};
var BELTG = {
  upper: 'Strap',
  interior: 'Inside',
  lacing: 'Buckle',
  brand: 'Leather in the buckle, logo',
  finish: 'Seam and holes',
};
var Gh = {
  upper_body: 'A',
  toe_box: 'A',
  vamp: 'A',
  quarter: 'A',
  medial_panel: 'A',
  lateral_panel: 'A',
  eyestay: 'B',
  heel_counter: 'B',
  heel_tab: 'C',
  mudguard: 'B',
  overlays: 'B',
  underlays: 'D',
  collar: 'J',
  ankle_support: 'L',
  outsole: 'O',
  midsole: 'W',
  outsole_tread: 'O',
  heel_outsole: 'O',
  forefoot_outsole: 'O',
  arch: 'G',
  sidewall: 'V',
  cushion_insert: 'F',
  heel_cushion: 'F',
  forefoot_cushion: 'F',
  lining: 'L',
  sock_liner: 'L',
  insole: 'N',
  footbed: 'N',
  heel_padding: 'L',
  tongue_padding: 'L',
  laces: 'K',
  lace_tips: 'K2',
  lace_loops: 'K3',
  eyelets: 'M',
  lace_cage: 'U',
  lace_locks: 'M',
  tongue: 'T',
  tongue_label: 'C',
  tongue_logo: 'X',
  heel_logo: 'X2',
  insole_logo: 'X3',
  side_logo: 'I',
  emblem: 'E',
  stitching: 'S',
  reflective: 'R',
  mesh_sections: 'H',
  perforations: 'P',
  tpu: 'U',
  rubber: 'Y',
  metallic: 'M',
};
var Kh = {
  upper_body: 'A',
  toe_box: 'B',
  vamp: 'A',
  quarter: 'A',
  heel_counter: 'B',
  eyestay: 'B',
  heel_tab: 'B',
  collar: 'J',
  tongue: 'A',
  tongue_padding: 'L',
  lining: 'L',
  sock_liner: 'L',
  insole: 'L',
  footbed: 'N',
  heel_padding: 'L',
  laces: 'K',
  lace_tips: 'K2',
  eyelets: 'M',
  lace_loops: 'K3',
  overlays: 'B',
  mudguard: 'B',
  underlays: 'D',
  lace_cage: 'B',
  lace_locks: 'M',
  lateral_panel: 'A',
  medial_panel: 'A',
  midsole: 'W',
  sidewall: 'W',
  outsole: 'O',
  forefoot_outsole: 'Hs',
  outsole_tread: 'Hs',
  arch: 'Q',
  heel_outsole: 'W',
  rubber: 'Hs',
  metallic: 'M2',
  stitching: 'S',
  perforations: 'P',
  tongue_logo: 'X',
  heel_logo: 'X',
  insole_logo: 'X3',
  emblem: 'E',
  heel_cushion: 'F',
  forefoot_cushion: 'F',
};
var Yh = {
  sneaker: {
    B: 'A',
    C: 'B',
    D: 'A',
    J: 'L',
    V: 'W',
    G: 'O',
    T: 'A',
    H: 'D',
    K2: 'K',
    K3: 'C',
    I: 'C',
    E: 'C',
    U: 'C',
    Y: 'O',
    X2: 'X',
    X3: 'X',
    F: ['#efe9dc', 'eva'],
    N: ['#d8d3c8', 'eva'],
    R: ['#cfd4da', 'reflective'],
    P: ['#17181a', 'void'],
    M: ['#c9ccd1', 'metal', 'polished'],
  },
  dress: {
    B: 'A',
    J: 'A',
    D: 'A',
    K2: 'K',
    K3: 'B',
    F: ['#e9ddc6', 'eva'],
    N: ['#b28b5c', 'sole_leather'],
    Hs: ['#1a1a1c', 'rubber'],
    Q: 'W',
    M: ['#c9ccd1', 'metal', 'polished'],
    M2: ['#c9a24b', 'metal', 'polished'],
    P: ['#140b07', 'void'],
    E: 'X',
  },
};
var looksByModel = {};
var An = ['#c9ccd1', 'metal', 'polished'];
var Vh = {
  strap: ['#efe9df', 'leather'],
  inside: '#e9e1d4',
  edge: '#d9cfc0',
  seam: '#d3cabb',
  metal: An,
  stamp: '#b7ae9f',
};
function Qh(e, t) {
  let o = e.belt || Vh,
    s = ([r, i, c, h]) => ({
      c: r,
      m: i,
      ...(c
        ? {
            g: c,
          }
        : {}),
      ...(h || {}),
    }),
    a = {
      upper_body: o.strap,
      overlays: o.strap,
      tongue_label: o.inlay || o.strap,
      lining: [o.inside, 'leather'],
      collar: [o.edge, 'paint'],
      stitching: [o.seam, 'thread'],
      lace_locks: o.metal,
      perforations: ['#0d0a08', 'void'],
      insole_logo: [o.stamp, 'print'],
    },
    n = {};
  for (let r of t) a[r] && ((n[r] = s(a[r])), r === 'insole_logo' && (n[r].mark = 'mark'));
  return n;
}
function Ah(e, t) {
  let o = partsForLook(e, 0, t),
    s = modelById[e].fam === 'dress',
    a = '#efe9df',
    n = '#eae3d7',
    r = '#e9e1d4',
    i = s ? '#1e1e20' : '#dfe2e6',
    c = s ? '#1e1e20' : '#f1f0ed';
  for (let h in o) {
    let f = o[h],
      [, u, d] = PARTS[h] || ['', 'upper', 'up'];
    (delete f.pt,
      delete f.gr,
      delete f.g,
      ['suede', 'patent', 'nubuck'].includes(f.m) && (f.m = 'leather'),
      f.m === 'foil' && (f.m = 'print'),
      (f.c =
        f.m === 'metal'
          ? '#c9ccd1'
          : f.m === 'thread'
            ? '#d3cabb'
            : f.m === 'void'
              ? '#c4bbab'
              : d === 'logo'
                ? '#b7ae9f'
                : h === 'side_logo' || h === 'emblem' || h === 'tongue_label'
                  ? '#ddd5c7'
                  : d === 'refl'
                    ? '#dfe2e6'
                    : /cushion|padding/.test(h) || u === 'interior'
                      ? r
                      : h === 'midsole' || h === 'sidewall'
                        ? c
                        : u === 'sole' || d === 'rub'
                          ? i
                          : h === 'tpu' || (h === 'lace_cage' && !s)
                            ? '#e3e5e8'
                            : u === 'lacing'
                              ? '#f3f0e9'
                              : [
                                    'eyestay',
                                    'heel_counter',
                                    'heel_tab',
                                    'mudguard',
                                    'overlays',
                                    'collar',
                                  ].includes(h)
                                ? n
                                : h === 'underlays' || d === 'mesh'
                                  ? '#e6dfd2'
                                  : a),
      f.m === 'metal' && (f.g = 'polished'),
      h === 'eyelets' &&
        modelById[e].type === 'dress' &&
        !modelById[e].build.includes('clip') &&
        ((f.c = '#cfc7b8'), (f.g = 'brushed')),
      ['mesh', 'elast'].includes((modelById[e].fit || {})[h]) && ((f.c = '#d0bd9a'), (f.m = 'knit')),
      (modelById[e].fit || {})[h] === 'velcro' && ((f.c = '#b5bdb4'), (f.m = 'velcro')));
  }
  return o;
}
var eu = (e, t) =>
  '#' +
  [1, 3, 5]
    .map((o) =>
      Math.round(parseInt(e.slice(o, o + 2), 16) * t)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
function partsForLook(e, t, o) {
  if (modelById[e] && modelById[e].type === 'belts')
    return Qh((looksByModel[e] || [])[t] || (looksByModel[e] || [])[0] || {}, o);
  let s = modelById[e],
    a = s.fam,
    n = a === 'dress' ? Kh : Gh,
    r = (looksByModel[e] || looksByModel.court)[t] || (looksByModel[e] || looksByModel.court)[0],
    i = {};
  if (r.plain) return Ah(e, o);
  let c = (h) => {
    let f = r.r[h],
      u = 0;
    for (; !f && u++ < 6;) {
      let d = Yh[a][h];
      if (Array.isArray(d)) f = d;
      else if (d) ((h = d), (f = r.r[h]));
      else break;
    }
    return f || ['#cfd2d6', 'leather'];
  };
  for (let h of o) {
    if (h === 'custom_text' || h === 'custom_initials') continue;
    let f = PARTS[h] ? PARTS[h][2] : 'up',
      u = r.r[h] || c(n[h] || 'A'),
      [d, l, b] = u;
    (h === 'eyelets' &&
      s.type === 'dress' &&
      !r.r.eyelets &&
      !s.build.includes('clip') &&
      ((d = eu(c('A')[0], 0.72)), (l = 'metal'), (b = 'brushed')),
      ['out', 'rub'].includes(f) && a === 'sneaker' && !['rubber', 'tpu'].includes(l) && (l = 'rubber'),
      f === 'tpu' && (l = 'tpu'),
      f === 'emb' && ((l = l === 'foil' ? 'metal' : 'tpu'), (b = void 0)),
      f === 'arch' && a === 'sneaker' && (l = 'tpu'),
      f === 'cage' && a === 'sneaker' && (l = 'tpu'),
      f === 'label' && !['leather', 'synthetic', 'tpu'].includes(l) && (l = 'leather'),
      ((f === 'tip' && a !== 'dress') || (h === 'lace_tips' && (l === 'cord' || l === 'waxcord'))) &&
        (l = l === 'metal' ? l : 'tpu'),
      f === 'loop' && a === 'sneaker' && (l = 'canvas'),
      f === 'ins' && a === 'sneaker' && (l = 'eva'),
      f === 'soft' && a === 'sneaker' && l === 'tpu' && (l = 'synthetic'),
      f === 'ov' && ['cord'].includes(l) && (l = 'leather'),
      f === 'mesh' && !['mesh', 'knit', 'knit_dense', 'knit_fused', 'recycled'].includes(l) && (l = 'mesh'),
      f === 'lin' && a === 'sneaker' && ['suede', 'nubuck'].includes(l) && (l = 'leather'),
      f === 'metal' && l !== 'metal' && (l = 'metal'),
      (i[h] = {
        c: d,
        m: l,
      }),
      b && (i[h].g = b),
      f === 'logo' && (i[h].mark = h === 'heel_logo' && a === 'sneaker' ? 'amp' : 'mark'));
  }
  return Object.assign(i, JSON.parse(JSON.stringify(r.parts || {})));
}
var SEEN = {
  belt: 'upper_body lining collar stitching overlays lace_locks tongue_label perforations',
  beltdj: 'upper_body lining collar stitching lace_locks',
  azor: 'upper_body eyestay stitching heel_tab heel_logo collar lining tongue eyelets laces',
  scala: 'upper_body stitching heel_tab heel_logo collar lining tongue eyelets laces',
  wingtip:
    'upper_body vamp stitching eyestay perforations toe_box heel_counter heel_tab heel_logo collar lining tongue eyelets laces',
  amber:
    'upper_body vamp underlays stitching overlays metallic mudguard lace_tips laces heel_tab collar lining tongue heel_logo',
  valencia:
    'upper_body quarter stitching heel_counter overlays lace_locks eyelets collar heel_tab lace_loops lining heel_logo',
  oxford:
    'upper_body vamp stitching eyestay toe_box heel_tab heel_counter heel_logo collar lining tongue eyelets laces',
  derby: 'upper_body tongue quarter stitching heel_counter heel_tab collar lining eyelets laces heel_logo',
  split:
    'upper_body tongue quarter stitching heel_counter heel_tab underlays collar lining eyelets laces heel_logo',
  longwing:
    'upper_body tongue toe_box stitching perforations quarter heel_tab collar lining eyelets laces heel_logo',
  monk: 'upper_body tongue toe_box stitching quarter medial_panel lace_cage lace_locks eyelets overlays heel_counter heel_tab collar lining heel_logo',
  capboot:
    'upper_body tongue quarter stitching toe_box heel_counter heel_tab collar lining heel_logo lace_loops eyelets laces',
  mocboot:
    'upper_body tongue quarter stitching vamp underlays heel_counter heel_tab collar lining heel_logo lace_loops eyelets laces',
  wingboot:
    'upper_body tongue toe_box stitching perforations quarter heel_counter heel_tab collar lining heel_logo lace_loops eyelets laces',
  chelsea: 'lateral_panel medial_panel quarter upper_body stitching collar heel_tab lace_loops lining',
  octavian:
    'upper_body toe_box stitching quarter medial_panel lace_cage lace_locks eyelets overlays heel_counter collar heel_tab lace_loops lining heel_logo',
  chukka: 'upper_body tongue quarter stitching eyelets laces heel_tab collar lining heel_logo',
  trainers:
    'upper_body quarter stitching eyestay tongue heel_tab collar lining eyelets laces tongue_label heel_logo',
  multi:
    'vamp quarter stitching lateral_panel medial_panel mudguard eyestay heel_counter heel_tab tongue collar lining eyelets laces tongue_label heel_logo',
  hightop:
    'upper_body mudguard stitching quarter lateral_panel medial_panel ankle_support eyestay heel_counter heel_tab tongue collar lining eyelets laces tongue_label lace_loops heel_logo',
  chelsport:
    'lateral_panel stitching medial_panel upper_body underlays heel_tab collar lining heel_logo lace_loops',
  belgsneak: 'upper_body vamp underlays stitching collar heel_tab laces lining heel_logo',
  belgslip: 'upper_body vamp underlays stitching collar heel_tab laces lining heel_logo',
  prince: 'upper_body quarter stitching tongue collar heel_tab lining heel_logo',
  crosstrap: 'vamp lining stitching quarter overlays eyestay lace_loops insole insole_logo',
  bandslide: 'vamp stitching lining insole insole_logo',
  twostrap: 'vamp lining stitching quarter lace_cage underlays overlays insole insole_logo',
  threestrap: 'vamp lining stitching overlays quarter lace_cage lace_locks eyelets insole insole_logo',
  torino:
    'upper_body toe_box stitching mudguard lateral_panel quarter mesh_sections medial_panel heel_counter heel_tab reflective collar lining eyestay tongue tongue_label eyelets laces heel_logo',
  court:
    'upper_body toe_box vamp mudguard stitching lateral_panel overlays quarter mesh_sections side_logo medial_panel heel_counter heel_tab reflective tpu collar lining eyestay tongue tongue_label eyelets laces lace_locks heel_logo',
  runner:
    'upper_body mesh_sections vamp toe_box mudguard lateral_panel underlays quarter lace_cage reflective ankle_support medial_panel overlays heel_counter tpu heel_tab stitching collar lining eyestay tongue tongue_label lace_loops eyelets laces lace_locks heel_logo',
  hoops:
    'upper_body toe_box vamp stitching mudguard lateral_panel underlays quarter mesh_sections ankle_support overlays side_logo medial_panel heel_counter heel_tab reflective tpu collar lining eyestay tongue tongue_label lace_loops eyelets laces lace_locks heel_logo',
};
var SIDED = {
  oxford:
    'upper_body eyestay collar stitching eyelets sidewall midsole outsole heel_outsole forefoot_outsole outsole_tread arch heel_cushion forefoot_cushion rubber',
  azor: 'upper_body eyestay collar stitching eyelets perforations sidewall midsole outsole heel_outsole forefoot_outsole outsole_tread arch heel_cushion forefoot_cushion rubber',
  scala:
    'upper_body collar stitching eyelets perforations sidewall midsole outsole heel_outsole forefoot_outsole outsole_tread arch heel_cushion forefoot_cushion rubber',
  monk: 'upper_body collar stitching sidewall midsole outsole heel_outsole forefoot_outsole outsole_tread arch heel_cushion forefoot_cushion rubber',
  derby:
    'upper_body quarter collar stitching eyelets sidewall midsole outsole heel_outsole forefoot_outsole outsole_tread arch heel_cushion forefoot_cushion rubber',
  amber:
    'upper_body collar stitching sidewall midsole outsole heel_outsole forefoot_outsole outsole_tread arch heel_cushion forefoot_cushion rubber',
  wingtip:
    'upper_body eyestay collar stitching eyelets perforations sidewall midsole outsole heel_outsole forefoot_outsole outsole_tread arch heel_cushion forefoot_cushion rubber',
  longwing:
    'upper_body quarter collar stitching eyelets perforations sidewall midsole outsole heel_outsole forefoot_outsole outsole_tread arch heel_cushion forefoot_cushion rubber',
  split:
    'upper_body quarter collar stitching eyelets sidewall midsole outsole heel_outsole forefoot_outsole outsole_tread arch heel_cushion forefoot_cushion rubber',
  chelsea:
    'upper_body quarter collar stitching sidewall midsole outsole heel_outsole forefoot_outsole outsole_tread arch heel_cushion forefoot_cushion rubber',
  capboot:
    'upper_body quarter collar stitching eyelets sidewall midsole outsole heel_outsole forefoot_outsole outsole_tread arch heel_cushion forefoot_cushion rubber',
  mocboot:
    'upper_body quarter collar stitching eyelets sidewall midsole outsole heel_outsole forefoot_outsole outsole_tread arch heel_cushion forefoot_cushion rubber',
  wingboot:
    'upper_body quarter collar stitching eyelets perforations sidewall midsole outsole heel_outsole forefoot_outsole outsole_tread arch heel_cushion forefoot_cushion rubber',
  valencia:
    'upper_body quarter collar stitching sidewall midsole outsole heel_outsole forefoot_outsole outsole_tread arch heel_cushion forefoot_cushion rubber',
  octavian:
    'upper_body collar stitching sidewall midsole outsole heel_outsole forefoot_outsole outsole_tread arch heel_cushion forefoot_cushion rubber',
  chukka:
    'upper_body quarter collar stitching eyelets sidewall midsole outsole heel_outsole forefoot_outsole outsole_tread arch heel_cushion forefoot_cushion rubber',
  trainers:
    'upper_body quarter eyestay collar stitching eyelets sidewall midsole outsole heel_outsole forefoot_outsole outsole_tread arch cushion_insert heel_cushion forefoot_cushion',
  multi:
    'upper_body quarter eyestay collar mudguard stitching eyelets perforations sidewall midsole outsole heel_outsole forefoot_outsole outsole_tread arch cushion_insert heel_cushion forefoot_cushion',
  hightop:
    'upper_body quarter eyestay collar mudguard ankle_support stitching eyelets sidewall midsole outsole heel_outsole forefoot_outsole outsole_tread arch cushion_insert heel_cushion forefoot_cushion',
  chelsport:
    'upper_body collar underlays stitching sidewall midsole outsole heel_outsole forefoot_outsole outsole_tread arch cushion_insert heel_cushion forefoot_cushion',
  belgsneak:
    'upper_body collar stitching sidewall midsole outsole heel_outsole forefoot_outsole outsole_tread arch cushion_insert heel_cushion forefoot_cushion',
  prince:
    'upper_body quarter collar stitching sidewall midsole outsole heel_outsole forefoot_outsole outsole_tread arch heel_cushion forefoot_cushion rubber',
  belgslip:
    'upper_body collar stitching sidewall midsole outsole heel_outsole forefoot_outsole outsole_tread arch heel_cushion forefoot_cushion rubber',
  crosstrap:
    'sidewall midsole outsole heel_outsole forefoot_outsole outsole_tread arch heel_cushion forefoot_cushion rubber',
  bandslide: 'sidewall midsole outsole heel_outsole forefoot_outsole outsole_tread arch',
  twostrap: 'sidewall midsole outsole heel_outsole forefoot_outsole outsole_tread arch',
  threestrap: 'sidewall midsole outsole heel_outsole forefoot_outsole outsole_tread arch',
  torino:
    'upper_body quarter eyestay collar mudguard mesh_sections side_logo reflective stitching eyelets lace_loops perforations sidewall midsole outsole heel_outsole forefoot_outsole outsole_tread arch cushion_insert heel_cushion forefoot_cushion rubber',
  court:
    'upper_body quarter eyestay collar overlays underlays mudguard mesh_sections side_logo ankle_support reflective tpu stitching eyelets lace_loops perforations sidewall midsole outsole heel_outsole forefoot_outsole outsole_tread arch cushion_insert heel_cushion forefoot_cushion rubber',
  runner:
    'upper_body quarter eyestay collar overlays underlays mudguard mesh_sections side_logo lace_cage ankle_support reflective tpu stitching eyelets lace_loops sidewall midsole outsole heel_outsole forefoot_outsole outsole_tread arch cushion_insert heel_cushion forefoot_cushion rubber',
  hoops:
    'upper_body quarter eyestay collar overlays underlays mudguard mesh_sections side_logo ankle_support reflective tpu stitching eyelets lace_loops perforations sidewall midsole outsole heel_outsole forefoot_outsole outsole_tread arch cushion_insert heel_cushion forefoot_cushion rubber',
  belt: 'upper_body collar stitching',
};
var MESH_PARTS = {
  belt: {
    components: [
      'upper_body',
      'lining',
      'collar',
      'stitching',
      'overlays',
      'lace_locks',
      'tongue_label',
      'perforations',
      'eyelet_core',
      'insole_logo',
      'custom_text',
    ],
    options: {
      clip: ['signature', 'arc', 'knot', 'duo'],
      strap: ['flat', 'stitch', 'padded'],
    },
  },
  beltdj: {
    components: ['upper_body', 'lining', 'collar', 'stitching', 'lace_locks', 'insole_logo', 'custom_text'],
    options: {
      strap: ['flat', 'stitch'],
    },
  },
  azor: {
    components: [
      'upper_body',
      'eyestay',
      'stitching',
      'perforations',
      'heel_tab',
      'heel_logo',
      'collar',
      'lining',
      'heel_padding',
      'tongue',
      'tongue_padding',
      'tongue_logo',
      'eyelets',
      'eyelet_core',
      'laces',
      'midsole',
      'sidewall',
      'outsole',
      'forefoot_outsole',
      'arch',
      'outsole_tread',
      'heel_outsole',
      'rubber',
      'metallic',
      'footbed',
      'insole',
      'sock_liner',
      'insole_logo',
      'heel_cushion',
      'forefoot_cushion',
      'emblem',
      'custom_text',
    ],
    options: {
      toe: ['ampersand', 'medallion'],
      welt: ['city', 'country', 'storm'],
      sole: ['commando', 'half', 'leather', 'studded'],
      heel: ['pitched', 'standard'],
    },
  },
  scala: {
    components: [
      'upper_body',
      'stitching',
      'perforations',
      'heel_tab',
      'heel_logo',
      'collar',
      'lining',
      'heel_padding',
      'tongue',
      'tongue_padding',
      'tongue_logo',
      'eyelets',
      'eyelet_core',
      'laces',
      'midsole',
      'sidewall',
      'outsole',
      'forefoot_outsole',
      'arch',
      'outsole_tread',
      'heel_outsole',
      'rubber',
      'metallic',
      'footbed',
      'insole',
      'sock_liner',
      'insole_logo',
      'heel_cushion',
      'forefoot_cushion',
      'emblem',
      'custom_text',
    ],
    options: {
      toe: ['ampersand', 'medallion'],
      welt: ['city', 'country', 'storm'],
      sole: ['commando', 'half', 'leather', 'studded'],
      heel: ['pitched', 'standard'],
    },
  },
  wingtip: {
    components: [
      'upper_body',
      'vamp',
      'stitching',
      'eyestay',
      'perforations',
      'toe_box',
      'heel_counter',
      'heel_tab',
      'heel_logo',
      'collar',
      'lining',
      'heel_padding',
      'tongue',
      'tongue_padding',
      'tongue_logo',
      'eyelets',
      'eyelet_core',
      'laces',
      'midsole',
      'sidewall',
      'outsole',
      'forefoot_outsole',
      'arch',
      'outsole_tread',
      'heel_outsole',
      'rubber',
      'metallic',
      'footbed',
      'insole',
      'sock_liner',
      'insole_logo',
      'heel_cushion',
      'forefoot_cushion',
      'emblem',
      'custom_text',
    ],
    options: {
      toe: ['ampersand', 'medallion'],
      welt: ['city', 'country', 'storm'],
      sole: ['commando', 'half', 'leather', 'studded'],
      heel: ['pitched', 'standard'],
    },
  },
  amber: {
    components: [
      'upper_body',
      'vamp',
      'underlays',
      'stitching',
      'overlays',
      'metallic',
      'mudguard',
      'lace_loops',
      'lace_tips',
      'laces',
      'eyelets',
      'heel_tab',
      'collar',
      'lining',
      'heel_padding',
      'tongue',
      'tongue_padding',
      'heel_logo',
      'midsole',
      'sidewall',
      'outsole',
      'forefoot_outsole',
      'arch',
      'outsole_tread',
      'heel_outsole',
      'rubber',
      'footbed',
      'insole',
      'sock_liner',
      'insole_logo',
      'heel_cushion',
      'forefoot_cushion',
      'emblem',
      'custom_text',
    ],
    options: {
      trim: ['bit', 'penny', 'tassel'],
      welt: ['city', 'country', 'storm'],
      sole: ['commando', 'half', 'leather', 'studded'],
      heel: ['pitched', 'standard'],
    },
  },
  valencia: {
    components: [
      'upper_body',
      'quarter',
      'stitching',
      'heel_counter',
      'overlays',
      'lace_locks',
      'eyelets',
      'eyelet_core',
      'collar',
      'heel_tab',
      'lace_loops',
      'lining',
      'heel_padding',
      'heel_logo',
      'midsole',
      'sidewall',
      'outsole',
      'forefoot_outsole',
      'arch',
      'outsole_tread',
      'heel_outsole',
      'rubber',
      'metallic',
      'footbed',
      'insole',
      'sock_liner',
      'insole_logo',
      'heel_cushion',
      'forefoot_cushion',
      'emblem',
      'custom_text',
    ],
    options: {
      clip: ['hook', 'plate', 'ring', 'turn'],
      welt: ['city', 'country', 'storm'],
      sole: ['commando', 'half', 'leather', 'studded'],
      heel: ['pitched', 'standard'],
    },
  },
  oxford: {
    components: [
      'upper_body',
      'vamp',
      'stitching',
      'eyestay',
      'toe_box',
      'heel_tab',
      'heel_counter',
      'heel_logo',
      'collar',
      'lining',
      'heel_padding',
      'tongue',
      'tongue_padding',
      'tongue_logo',
      'eyelets',
      'eyelet_core',
      'laces',
      'midsole',
      'sidewall',
      'outsole',
      'forefoot_outsole',
      'arch',
      'outsole_tread',
      'heel_outsole',
      'rubber',
      'metallic',
      'footbed',
      'insole',
      'sock_liner',
      'insole_logo',
      'heel_cushion',
      'forefoot_cushion',
      'emblem',
      'custom_text',
    ],
    options: {
      welt: ['city', 'country', 'storm'],
      sole: ['commando', 'half', 'leather', 'studded'],
      heel: ['pitched', 'standard'],
    },
  },
  derby: {
    components: [
      'upper_body',
      'tongue',
      'tongue_padding',
      'tongue_logo',
      'quarter',
      'stitching',
      'heel_counter',
      'heel_tab',
      'collar',
      'lining',
      'heel_padding',
      'eyelets',
      'eyelet_core',
      'laces',
      'heel_logo',
      'midsole',
      'sidewall',
      'outsole',
      'forefoot_outsole',
      'arch',
      'outsole_tread',
      'heel_outsole',
      'rubber',
      'metallic',
      'footbed',
      'insole',
      'sock_liner',
      'insole_logo',
      'heel_cushion',
      'forefoot_cushion',
      'emblem',
      'custom_text',
    ],
    options: {
      welt: ['city', 'country', 'storm'],
      sole: ['commando', 'half', 'leather', 'studded'],
      heel: ['pitched', 'standard'],
    },
  },
  split: {
    components: [
      'upper_body',
      'tongue',
      'tongue_padding',
      'tongue_logo',
      'quarter',
      'stitching',
      'heel_counter',
      'heel_tab',
      'vamp',
      'underlays',
      'collar',
      'lining',
      'heel_padding',
      'eyelets',
      'eyelet_core',
      'laces',
      'heel_logo',
      'midsole',
      'sidewall',
      'outsole',
      'forefoot_outsole',
      'arch',
      'outsole_tread',
      'heel_outsole',
      'rubber',
      'metallic',
      'footbed',
      'insole',
      'sock_liner',
      'insole_logo',
      'heel_cushion',
      'forefoot_cushion',
      'emblem',
      'custom_text',
    ],
    options: {
      welt: ['city', 'country', 'storm'],
      sole: ['commando', 'half', 'leather', 'studded'],
      heel: ['pitched', 'standard'],
    },
  },
  longwing: {
    components: [
      'upper_body',
      'tongue',
      'tongue_padding',
      'tongue_logo',
      'toe_box',
      'stitching',
      'perforations',
      'quarter',
      'heel_tab',
      'collar',
      'lining',
      'heel_padding',
      'eyelets',
      'eyelet_core',
      'laces',
      'heel_logo',
      'midsole',
      'sidewall',
      'outsole',
      'forefoot_outsole',
      'arch',
      'outsole_tread',
      'heel_outsole',
      'rubber',
      'metallic',
      'footbed',
      'insole',
      'sock_liner',
      'insole_logo',
      'heel_cushion',
      'forefoot_cushion',
      'emblem',
      'custom_text',
    ],
    options: {
      toe: ['ampersand', 'medallion'],
      welt: ['city', 'country', 'storm'],
      sole: ['commando', 'half', 'leather', 'studded'],
      heel: ['pitched', 'standard'],
    },
  },
  monk: {
    components: [
      'upper_body',
      'tongue',
      'tongue_padding',
      'tongue_logo',
      'toe_box',
      'stitching',
      'quarter',
      'medial_panel',
      'lace_cage',
      'lace_locks',
      'eyelets',
      'eyelet_core',
      'overlays',
      'heel_counter',
      'heel_tab',
      'collar',
      'lining',
      'heel_padding',
      'heel_logo',
      'midsole',
      'sidewall',
      'outsole',
      'forefoot_outsole',
      'arch',
      'outsole_tread',
      'heel_outsole',
      'rubber',
      'metallic',
      'footbed',
      'insole',
      'sock_liner',
      'insole_logo',
      'heel_cushion',
      'forefoot_cushion',
      'emblem',
      'custom_text',
    ],
    options: {
      clip: ['hook', 'plate', 'ring', 'turn'],
      welt: ['city', 'country', 'storm'],
      sole: ['commando', 'half', 'leather', 'studded'],
      heel: ['pitched', 'standard'],
    },
  },
  capboot: {
    components: [
      'upper_body',
      'tongue',
      'tongue_padding',
      'tongue_logo',
      'quarter',
      'stitching',
      'toe_box',
      'heel_counter',
      'heel_tab',
      'collar',
      'lining',
      'heel_padding',
      'heel_logo',
      'lace_loops',
      'eyelets',
      'eyelet_core',
      'laces',
      'metallic',
      'midsole',
      'sidewall',
      'outsole',
      'forefoot_outsole',
      'arch',
      'outsole_tread',
      'heel_outsole',
      'rubber',
      'footbed',
      'insole',
      'sock_liner',
      'insole_logo',
      'heel_cushion',
      'forefoot_cushion',
      'emblem',
      'custom_text',
    ],
    options: {
      welt: ['city', 'country', 'storm'],
      sole: ['commando', 'half', 'leather', 'studded'],
      heel: ['pitched', 'standard'],
    },
  },
  mocboot: {
    components: [
      'upper_body',
      'tongue',
      'tongue_padding',
      'tongue_logo',
      'quarter',
      'stitching',
      'vamp',
      'underlays',
      'heel_counter',
      'heel_tab',
      'collar',
      'lining',
      'heel_padding',
      'heel_logo',
      'lace_loops',
      'eyelets',
      'eyelet_core',
      'laces',
      'metallic',
      'midsole',
      'sidewall',
      'outsole',
      'forefoot_outsole',
      'arch',
      'outsole_tread',
      'heel_outsole',
      'rubber',
      'footbed',
      'insole',
      'sock_liner',
      'insole_logo',
      'heel_cushion',
      'forefoot_cushion',
      'emblem',
      'custom_text',
    ],
    options: {
      welt: ['city', 'country', 'storm'],
      sole: ['commando', 'half', 'leather', 'studded'],
      heel: ['pitched', 'standard'],
    },
  },
  wingboot: {
    components: [
      'upper_body',
      'tongue',
      'tongue_padding',
      'tongue_logo',
      'toe_box',
      'stitching',
      'perforations',
      'quarter',
      'heel_counter',
      'heel_tab',
      'collar',
      'lining',
      'heel_padding',
      'heel_logo',
      'lace_loops',
      'eyelets',
      'eyelet_core',
      'laces',
      'metallic',
      'midsole',
      'sidewall',
      'outsole',
      'forefoot_outsole',
      'arch',
      'outsole_tread',
      'heel_outsole',
      'rubber',
      'footbed',
      'insole',
      'sock_liner',
      'insole_logo',
      'heel_cushion',
      'forefoot_cushion',
      'emblem',
      'custom_text',
    ],
    options: {
      toe: ['ampersand', 'medallion'],
      welt: ['city', 'country', 'storm'],
      sole: ['commando', 'half', 'leather', 'studded'],
      heel: ['pitched', 'standard'],
    },
  },
  chelsea: {
    components: [
      'lateral_panel',
      'medial_panel',
      'quarter',
      'upper_body',
      'stitching',
      'collar',
      'heel_tab',
      'lace_loops',
      'lining',
      'heel_padding',
      'heel_logo',
      'midsole',
      'sidewall',
      'outsole',
      'forefoot_outsole',
      'arch',
      'outsole_tread',
      'heel_outsole',
      'rubber',
      'metallic',
      'footbed',
      'insole',
      'sock_liner',
      'insole_logo',
      'heel_cushion',
      'forefoot_cushion',
      'emblem',
      'custom_text',
    ],
    options: {
      welt: ['city', 'country', 'storm'],
      sole: ['commando', 'half', 'leather', 'studded'],
      heel: ['pitched', 'standard'],
    },
  },
  octavian: {
    components: [
      'upper_body',
      'toe_box',
      'stitching',
      'quarter',
      'medial_panel',
      'lace_cage',
      'lace_locks',
      'eyelets',
      'eyelet_core',
      'overlays',
      'heel_counter',
      'collar',
      'heel_tab',
      'lace_loops',
      'lining',
      'heel_padding',
      'heel_logo',
      'midsole',
      'sidewall',
      'outsole',
      'forefoot_outsole',
      'arch',
      'outsole_tread',
      'heel_outsole',
      'rubber',
      'metallic',
      'footbed',
      'insole',
      'sock_liner',
      'insole_logo',
      'heel_cushion',
      'forefoot_cushion',
      'emblem',
      'custom_text',
    ],
    options: {
      clip: ['hook', 'plate', 'ring', 'turn'],
      welt: ['city', 'country', 'storm'],
      sole: ['commando', 'half', 'leather', 'studded'],
      heel: ['pitched', 'standard'],
    },
  },
  chukka: {
    components: [
      'upper_body',
      'tongue',
      'tongue_padding',
      'tongue_logo',
      'quarter',
      'stitching',
      'eyelets',
      'eyelet_core',
      'laces',
      'heel_tab',
      'collar',
      'lining',
      'heel_padding',
      'heel_logo',
      'midsole',
      'sidewall',
      'outsole',
      'forefoot_outsole',
      'arch',
      'outsole_tread',
      'heel_outsole',
      'rubber',
      'metallic',
      'footbed',
      'insole',
      'sock_liner',
      'insole_logo',
      'heel_cushion',
      'forefoot_cushion',
      'emblem',
      'custom_text',
    ],
    options: {
      welt: ['city', 'country', 'storm'],
      sole: ['commando', 'half', 'leather', 'studded'],
      heel: ['pitched', 'standard'],
    },
  },
  trainers: {
    components: [
      'upper_body',
      'quarter',
      'stitching',
      'eyestay',
      'tongue',
      'tongue_padding',
      'heel_tab',
      'collar',
      'lining',
      'heel_padding',
      'eyelets',
      'eyelet_core',
      'laces',
      'tongue_label',
      'tongue_logo',
      'heel_logo',
      'midsole',
      'outsole',
      'sidewall',
      'footbed',
      'insole',
      'sock_liner',
      'insole_logo',
      'heel_cushion',
      'forefoot_cushion',
      'cushion_insert',
      'heel_outsole',
      'forefoot_outsole',
      'arch',
      'outsole_tread',
      'emblem',
      'custom_text',
    ],
    options: {},
  },
  multi: {
    components: [
      'upper_body',
      'perforations',
      'vamp',
      'quarter',
      'stitching',
      'lateral_panel',
      'medial_panel',
      'mudguard',
      'eyestay',
      'heel_counter',
      'heel_tab',
      'tongue',
      'tongue_padding',
      'collar',
      'lining',
      'heel_padding',
      'eyelets',
      'eyelet_core',
      'laces',
      'tongue_label',
      'tongue_logo',
      'heel_logo',
      'midsole',
      'outsole',
      'sidewall',
      'footbed',
      'insole',
      'sock_liner',
      'insole_logo',
      'heel_cushion',
      'forefoot_cushion',
      'cushion_insert',
      'heel_outsole',
      'forefoot_outsole',
      'arch',
      'outsole_tread',
      'emblem',
      'custom_text',
    ],
    options: {},
  },
  hightop: {
    components: [
      'upper_body',
      'mudguard',
      'stitching',
      'quarter',
      'lateral_panel',
      'medial_panel',
      'ankle_support',
      'eyestay',
      'heel_counter',
      'heel_tab',
      'tongue',
      'tongue_padding',
      'collar',
      'lining',
      'heel_padding',
      'eyelets',
      'eyelet_core',
      'laces',
      'tongue_label',
      'tongue_logo',
      'lace_loops',
      'heel_logo',
      'midsole',
      'outsole',
      'sidewall',
      'footbed',
      'insole',
      'sock_liner',
      'insole_logo',
      'heel_cushion',
      'forefoot_cushion',
      'cushion_insert',
      'heel_outsole',
      'forefoot_outsole',
      'arch',
      'outsole_tread',
      'emblem',
      'custom_text',
    ],
    options: {},
  },
  chelsport: {
    components: [
      'lateral_panel',
      'stitching',
      'medial_panel',
      'upper_body',
      'underlays',
      'heel_tab',
      'collar',
      'lining',
      'heel_padding',
      'heel_logo',
      'lace_loops',
      'midsole',
      'outsole',
      'sidewall',
      'footbed',
      'insole',
      'sock_liner',
      'insole_logo',
      'heel_cushion',
      'forefoot_cushion',
      'cushion_insert',
      'heel_outsole',
      'forefoot_outsole',
      'arch',
      'outsole_tread',
      'emblem',
      'custom_text',
    ],
    options: {},
  },
  belgsneak: {
    components: [
      'upper_body',
      'vamp',
      'underlays',
      'stitching',
      'collar',
      'heel_tab',
      'laces',
      'lining',
      'heel_padding',
      'heel_logo',
      'midsole',
      'outsole',
      'sidewall',
      'footbed',
      'insole',
      'sock_liner',
      'insole_logo',
      'heel_cushion',
      'forefoot_cushion',
      'cushion_insert',
      'heel_outsole',
      'forefoot_outsole',
      'arch',
      'outsole_tread',
      'emblem',
      'custom_text',
    ],
    options: {},
  },
  belgslip: {
    components: [
      'upper_body',
      'vamp',
      'underlays',
      'stitching',
      'collar',
      'heel_tab',
      'laces',
      'lining',
      'heel_padding',
      'heel_logo',
      'midsole',
      'sidewall',
      'outsole',
      'forefoot_outsole',
      'arch',
      'outsole_tread',
      'heel_outsole',
      'rubber',
      'metallic',
      'footbed',
      'insole',
      'sock_liner',
      'insole_logo',
      'heel_cushion',
      'forefoot_cushion',
      'emblem',
      'custom_text',
    ],
    options: {
      welt: ['city', 'country', 'storm'],
      sole: ['commando', 'half', 'leather', 'studded'],
      heel: ['pitched', 'standard'],
    },
  },
  prince: {
    components: [
      'upper_body',
      'quarter',
      'stitching',
      'tongue',
      'tongue_padding',
      'collar',
      'heel_tab',
      'lining',
      'heel_padding',
      'heel_logo',
      'midsole',
      'sidewall',
      'outsole',
      'forefoot_outsole',
      'arch',
      'outsole_tread',
      'heel_outsole',
      'rubber',
      'metallic',
      'footbed',
      'insole',
      'sock_liner',
      'insole_logo',
      'heel_cushion',
      'forefoot_cushion',
      'emblem',
      'custom_text',
    ],
    options: {
      welt: ['city', 'country', 'storm'],
      sole: ['commando', 'half', 'leather', 'studded'],
      heel: ['pitched', 'standard'],
    },
  },
  crosstrap: {
    components: [
      'vamp',
      'lining',
      'stitching',
      'quarter',
      'overlays',
      'eyestay',
      'lace_loops',
      'midsole',
      'sidewall',
      'outsole',
      'forefoot_outsole',
      'arch',
      'outsole_tread',
      'heel_outsole',
      'rubber',
      'metallic',
      'footbed',
      'heel_cushion',
      'forefoot_cushion',
      'insole',
      'insole_logo',
      'emblem',
      'custom_text',
    ],
    options: {
      welt: ['city', 'country', 'storm'],
      sole: ['commando', 'half', 'leather', 'studded'],
      heel: ['pitched', 'standard'],
    },
  },
  bandslide: {
    components: [
      'vamp',
      'stitching',
      'lining',
      'midsole',
      'insole',
      'sidewall',
      'outsole',
      'heel_outsole',
      'forefoot_outsole',
      'arch',
      'outsole_tread',
      'insole_logo',
      'emblem',
      'custom_text',
    ],
    options: {},
  },
  twostrap: {
    components: [
      'vamp',
      'lining',
      'stitching',
      'quarter',
      'lace_cage',
      'underlays',
      'overlays',
      'midsole',
      'insole',
      'sidewall',
      'outsole',
      'heel_outsole',
      'forefoot_outsole',
      'arch',
      'outsole_tread',
      'insole_logo',
      'emblem',
      'custom_text',
    ],
    options: {},
  },
  threestrap: {
    components: [
      'vamp',
      'lining',
      'stitching',
      'overlays',
      'quarter',
      'lace_cage',
      'lace_locks',
      'eyelets',
      'eyelet_core',
      'midsole',
      'insole',
      'sidewall',
      'outsole',
      'heel_outsole',
      'forefoot_outsole',
      'arch',
      'outsole_tread',
      'insole_logo',
      'emblem',
      'custom_text',
    ],
    options: {
      clip: ['hook', 'plate', 'ring', 'turn'],
    },
  },
  torino: {
    components: [
      'upper_body',
      'perforations',
      'toe_box',
      'stitching',
      'mudguard',
      'lateral_panel',
      'quarter',
      'mesh_sections',
      'side_logo',
      'metallic',
      'medial_panel',
      'heel_counter',
      'heel_tab',
      'reflective',
      'collar',
      'lining',
      'heel_padding',
      'eyestay',
      'tongue',
      'tongue_padding',
      'tongue_label',
      'tongue_logo',
      'eyelets',
      'eyelet_core',
      'laces',
      'lace_tips',
      'lace_loops',
      'heel_logo',
      'midsole',
      'outsole',
      'heel_cushion',
      'sidewall',
      'forefoot_cushion',
      'cushion_insert',
      'rubber',
      'footbed',
      'insole',
      'sock_liner',
      'insole_logo',
      'heel_outsole',
      'forefoot_outsole',
      'arch',
      'outsole_tread',
      'emblem',
      'custom_text',
    ],
    options: {},
  },
  court: {
    components: [
      'upper_body',
      'perforations',
      'toe_box',
      'vamp',
      'mudguard',
      'stitching',
      'lateral_panel',
      'underlays',
      'overlays',
      'quarter',
      'mesh_sections',
      'side_logo',
      'metallic',
      'medial_panel',
      'heel_counter',
      'heel_tab',
      'reflective',
      'tpu',
      'collar',
      'lining',
      'heel_padding',
      'ankle_support',
      'eyestay',
      'tongue',
      'tongue_padding',
      'tongue_label',
      'tongue_logo',
      'eyelets',
      'eyelet_core',
      'laces',
      'lace_tips',
      'lace_loops',
      'lace_locks',
      'heel_logo',
      'midsole',
      'outsole',
      'sidewall',
      'rubber',
      'arch',
      'footbed',
      'insole',
      'sock_liner',
      'insole_logo',
      'heel_cushion',
      'forefoot_cushion',
      'cushion_insert',
      'heel_outsole',
      'forefoot_outsole',
      'outsole_tread',
      'emblem',
      'custom_text',
    ],
    options: {},
  },
  runner: {
    components: [
      'upper_body',
      'mesh_sections',
      'vamp',
      'toe_box',
      'mudguard',
      'lateral_panel',
      'underlays',
      'quarter',
      'lace_cage',
      'reflective',
      'ankle_support',
      'side_logo',
      'medial_panel',
      'overlays',
      'heel_counter',
      'tpu',
      'heel_tab',
      'stitching',
      'collar',
      'lining',
      'heel_padding',
      'eyestay',
      'tongue',
      'tongue_padding',
      'tongue_label',
      'tongue_logo',
      'lace_loops',
      'eyelets',
      'eyelet_core',
      'laces',
      'lace_tips',
      'lace_locks',
      'heel_logo',
      'metallic',
      'midsole',
      'outsole',
      'heel_cushion',
      'forefoot_cushion',
      'arch',
      'cushion_insert',
      'sidewall',
      'rubber',
      'footbed',
      'insole',
      'sock_liner',
      'insole_logo',
      'heel_outsole',
      'forefoot_outsole',
      'outsole_tread',
      'emblem',
      'custom_text',
    ],
    options: {},
  },
  hoops: {
    components: [
      'upper_body',
      'perforations',
      'toe_box',
      'vamp',
      'stitching',
      'mudguard',
      'lateral_panel',
      'underlays',
      'quarter',
      'mesh_sections',
      'ankle_support',
      'overlays',
      'side_logo',
      'metallic',
      'medial_panel',
      'heel_counter',
      'heel_tab',
      'reflective',
      'tpu',
      'collar',
      'lining',
      'heel_padding',
      'eyestay',
      'tongue',
      'tongue_padding',
      'tongue_label',
      'tongue_logo',
      'lace_loops',
      'eyelets',
      'eyelet_core',
      'laces',
      'lace_tips',
      'lace_locks',
      'heel_logo',
      'midsole',
      'outsole',
      'heel_cushion',
      'cushion_insert',
      'arch',
      'forefoot_cushion',
      'sidewall',
      'rubber',
      'footbed',
      'insole',
      'sock_liner',
      'insole_logo',
      'heel_outsole',
      'forefoot_outsole',
      'outsole_tread',
      'emblem',
      'custom_text',
    ],
    options: {},
  },
};
var clone = (e) => JSON.parse(JSON.stringify(e));
var normHex = (e) => (
  (e = String(e).trim().replace('#', '')),
  e.length === 3 && (e = [...e].map((t) => t + t).join('')),
  '#' + e.toLowerCase()
);
var hexToRgb = (e) => {
  let t = parseInt(normHex(e).slice(1), 16);
  return [t >> 16, (t >> 8) & 255, t & 255];
};
var ou = PALETTES.flatMap((e) => e[1]);
var nc = ou.filter((e) => !e[2]);
var su = [
  ['Black', '#050505'],
  ['Black', '#1b1b1d'],
  ['Charcoal', '#303033'],
  ['Dark grey', '#4b4c50'],
  ['Mid grey', '#6f7176'],
  ['Grey', '#8f9398'],
  ['Light grey', '#c3c6ca'],
  ['Pale grey', '#dfe0e2'],
  ['White', '#f7f7f6'],
];
var au = [
  ['Silver', '#c9ccd1'],
  ['Gold', '#d1a448'],
  ['Gunmetal', '#4a4d53'],
  ['Copper', '#b06a3a'],
  ['Bronze', '#7a5a34'],
];
function colourName(e, t) {
  if (!e) return '';
  let o = !t && nc.find((c) => c[1] === String(e).toLowerCase());
  if (o) return o[0];
  let [s, a, n] = hexToRgb(e),
    r = null,
    i = 1e9;
  for (let c of t ? au : Math.max(s, a, n) - Math.min(s, a, n) < 13 ? su : nc) {
    let [h, f, u] = hexToRgb(c[1]),
      d = (s - h) ** 2 * 0.3 + (a - f) ** 2 * 0.59 + (n - u) ** 2 * 0.11;
    d < i && ((i = d), (r = c[0]));
  }
  return r;
}
var state = {
  settings: {
    rule: 'all',
    charges: {},
  },
  models: {},
  extra: [],
  mats: {},
  limits: {},
  maps: {},
  textures: [],
};
var nu = (e) => {
  let t = Object.keys(PARTS);
  return [...e].sort((o, s) => t.indexOf(o) - t.indexOf(s));
};
var partsOf = (e) => nu(pc(e));
var pc = (e) =>
  (state.maps[e] &&
    [...new Set(Object.values(state.maps[e]))].filter(
      (t) => t && t !== 'eyelet_core' && t !== 'custom_text',
    )) ||
  (MESH_PARTS[e] && MESH_PARTS[e].components.filter((t) => t !== 'eyelet_core' && t !== 'custom_text')) ||
  (state.extra.find((t) => t.id === e) || {}).parts ||
  [];
var Fa = null;
var mc = () => {
  if (!Fa || Fa.a !== state.models || Fa.b !== state.extra) {
    let e = modelList.map((s) => ({
        ...s,
        ...(state.models[s.id] || {}),
      })),
      t = state.extra.map((s) => {
        let a = {
          fam: 'sneaker',
          cats: [],
          labels: {},
          build: [],
          sizes: modelList[0].sizes,
          custom: 1,
          ...s,
          ...(state.models[s.id] || {}),
        };
        return !(a.build || []).length && (a.parts || []).some((n) => SOLE.includes(n))
          ? {
              ...a,
              build: ['tone'],
            }
          : a;
      }),
      o = [...e, ...t];
    Fa = {
      a: state.models,
      b: state.extra,
      all: o,
      by: Object.fromEntries(o.map((s) => [s.id, s])),
    };
  }
  return Fa;
};
var findModel = (e) => mc().by[e];
var isBeltModel = (e) => (findModel(e) || {}).type === 'belts';
var groupName = (e, t, o) => (isBeltModel(e) && (((findModel(e) || {}).groups || {})[t] || BELTG[t])) || o;
var buildName = (e, t) => (isBeltModel(e) && t === 'clip' ? 'Buckle' : BUILD[t][0]);
var buildVal = (e, t, o) => (BUILD[t][1].find((s) => s[0] === o) || [])[1] || '';
var iu = {
  beltdj: {
    stitching: ['strap', ['stitch']],
  },
  belt: {
    tongue_label: ['clip', ['signature', 'duo']],
    perforations: ['clip', ['arc']],
    stitching: ['strap', ['stitch', 'padded']],
  },
};
var here = (e, t) => {
  let o = (iu[e.model] || {})[t];
  return !o || o[1].includes((e.build || {})[o[0]]);
};
var lu = (e) => (buildOpts(e, 'clip')[0] || ['turn'])[0];
var free = () => (state.settings || {}).rule !== 'seen';
var isSole = (e) => SOLE.includes(e);
var isInside = (e, t) =>
  INSIDE.includes(t) &&
  !((findModel(e) || {}).type === 'slippers' && (t === 'insole' || t === 'insole_logo'));
var seenOn = (e, t) => (isVelcro(e, t) ? !0 : SEEN[e] ? (' ' + SEEN[e] + ' ').includes(' ' + t + ' ') : !0);
var hasClip = (e) => ((findModel(e) || {}).build || []).includes('clip');
var isClip = (e, t) => (t === 'lace_locks' || t === 'eyelets') && hasClip(e);
var clipName = (e) =>
  (CLIPC.find((t) => t[1] === String(e).toLowerCase()) || CLIPC.find((t) => t[1] === ji(e)))[0];
var ji = (e) => {
  let [t, o, s] = hexToRgb(e || '#c9ccd1'),
    a = (t * 0.3 + o * 0.59 + s * 0.11) / 255,
    n = Math.max(t, o, s) - Math.min(t, o, s);
  return CLIPC[a < 0.3 && n < 60 ? 2 : n > 34 ? 0 : 1][1];
};
var isVelcro = (e, t) => ((findModel(e) || {}).fit || {})[t] === 'velcro';
var tapeList = (e, t) => {
  let o = ((state.limits[e] || {})[t] || {}).cols,
    s = o ? VELC.filter((a) => o.includes(a[1])) : [];
  return s.length ? s : VELC;
};
var Fi = (e, t, o) => {
  let [s, a, n] = hexToRgb(o || '#111212'),
    r = VELC[0],
    i = 1e9;
  for (let c of e ? tapeList(e, t) : VELC) {
    let [h, f, u] = hexToRgb(c[1]),
      d = (s - h) ** 2 * 0.3 + (a - f) ** 2 * 0.59 + (n - u) ** 2 * 0.11;
    d < i && ((i = d), (r = c));
  }
  return r;
};
var tapeName = (e) => Fi(null, null, e)[0];
var hueName = (e, t, o) =>
  isClip(e, t)
    ? clipName(o.c)
    : isVelcro(e, t) && o.m === 'velcro'
      ? tapeName(o.c)
      : colourName(o.c, o.m === 'metal');
var du = (e, t) => {
  if (!hasClip(e) || !t.lace_locks) return t;
  let o = {
    c: ji(t.lace_locks.c),
    m: 'metal',
    g: 'polished',
  };
  return {
    ...t,
    lace_locks: o,
    ...(t.eyelets
      ? {
          eyelets: {
            ...o,
          },
        }
      : {}),
  };
};
var fixHardware = (e, t) => {
  let o = du(e, t);
  for (let s in o)
    if (isVelcro(e, s)) {
      let a = Fi(e, s, o[s].c)[1];
      (o[s].c !== a || o[s].m !== 'velcro' || Object.keys(o[s]).length > 2) &&
        (o = {
          ...o,
          [s]: {
            c: a,
            m: 'velcro',
          },
        });
    }
  return o;
};
var hasSides = (e, t) => (' ' + (SIDED[e] || '') + ' ').includes(' ' + t + ' ');
var slotsFor = (e, t) => (isBeltModel(e) ? ['Lo'] : hasSides(e, t) ? ['Lo', 'Li', 'Ro', 'Ri'] : ['Lo', 'Ro']);
var partAtSide = (e, t, o = 'Lo') => {
  let s = (e.alt || {})[t];
  return (s && s[hasSides(e.model, t) ? o : o[0] + 'o']) || e.parts[t];
};
function setAt(e, t, o) {
  let s = slotsFor(e.model, t),
    a = Object.fromEntries(s.map((i) => [i, o[i] || partAtSide(e, t, i)])),
    n = {},
    r = {
      ...(e.alt || {}),
    };
  e.parts[t] = a.Lo;
  for (let i of s.slice(1)) sameJson(a[i], a.Lo) || (n[i] = a[i]);
  (Object.keys(n).length ? (r[t] = n) : delete r[t], Object.keys(r).length ? (e.alt = r) : delete e.alt);
}
function sideParts(e, t) {
  if (!e.alt) return e.parts;
  let o = {
    ...e.parts,
  };
  for (let s in e.alt) o[s] && (o[s] = partAtSide(e, s, t));
  return (
    e.alt.lace_locks &&
      o.eyelets &&
      hasClip(e.model) &&
      (o.eyelets = {
        ...o.lace_locks,
      }),
    o
  );
}
var twoShoes = (e) =>
  Object.keys(e.alt || {}).some(
    (t) =>
      !sameJson(partAtSide(e, t, 'Lo'), partAtSide(e, t, 'Ro')) ||
      (hasSides(e.model, t) && !sameJson(partAtSide(e, t, 'Li'), partAtSide(e, t, 'Ri'))),
  ) || (e.text || []).some((t) => t.shoe);
var cu = {
  Lo: 'left shoe, outer side',
  Li: 'left shoe, inner side',
  Ro: 'right shoe, outer side',
  Ri: 'right shoe, inner side',
};
var hu = {
  'Lo Li Ro Ri': 'both shoes, both sides',
  'Lo Ro': 'outer side of both shoes',
  'Li Ri': 'inner side of both shoes',
  'Lo Li': 'left shoe',
  'Ro Ri': 'right shoe',
};
var placeName = (e, t) =>
  t === 2
    ? e.length > 1
      ? 'both shoes'
      : e[0] === 'Lo'
        ? 'left shoe'
        : 'right shoe'
    : hu[e.join(' ')] || e.map((o) => cu[o]).join('; ');
function versions(e, t) {
  let o = slotsFor(e.model, t);
  if (!(e.alt || {})[t])
    return [
      {
        p: e.parts[t],
        at: o,
        where: '',
      },
    ];
  let s = [];
  for (let a of o) {
    let n = partAtSide(e, t, a),
      r = s.find((i) => sameJson(i.p, n));
    r
      ? r.at.push(a)
      : s.push({
          p: n,
          at: [a],
        });
  }
  return s.map((a) => ({
    ...a,
    where: s.length < 2 ? '' : placeName(a.at, o.length),
  }));
}
var colourable = (e, t, o = free()) => {
  if ((t === 'eyelets' && hasClip(e)) || (!o && (isSole(t) || isInside(e, t)))) return !1;
  let s = (state.limits[e] || {})[t];
  return s && s.off != null ? !s.off : o || seenOn(e, t);
};
var shown = (e, t) => partsOf(e).filter((o) => colourable(e, o, t));
var trail = (e, t, o = free()) => {
  let s = (TRAIL_BY[e] || {})[t] || TRAIL[t];
  if (!s || colourable(e, t, o)) return null;
  let a = pc(e),
    n = a.includes(t) && s.slice(1).find((r) => a.includes(r) && colourable(e, r, o));
  return n ? [n, s[0]] : null;
};
var buildOpts = (e, t) => {
  let o = t === 'tone' && (state.limits[e] || {})._tone;
  return BUILD[t][1]
    .filter(
      (s) => t !== 'clip' || (s[3] || '') === ((findModel(e) || {}).clips || (isBeltModel(e) ? 'belts' : '')),
    )
    .filter((s) => t !== 'strap' || !(findModel(e) || {}).straps || findModel(e).straps.includes(s[0]))
    .filter(
      (s) =>
        t !== 'tone' ||
        ((s[0] !== 'white' || (findModel(e) || {}).fam !== 'dress') && (o || OFFER).includes(s[0])),
    );
};
var dr = (e) => {
  let t = findModel(e) || {};
  return t.fam !== 'dress' ? 'sneaker' : (t.build || []).includes('welt') ? 'dress' : 'slide';
};
var bc = (e, t) => {
  let [o, s, a] = hexToRgb(
      (
        t.midsole ||
        t.sidewall ||
        t.outsole || {
          c: '#151516',
        }
      ).c,
    ),
    n = (o * 0.3 + s * 0.59 + a * 0.11) / 255,
    r = Math.max(o, s, a) - Math.min(o, s, a);
  return n > 0.72 && r < 60 && dr(e) === 'sneaker'
    ? 'white'
    : n < 0.36 && r >= 15
      ? 'brown'
      : n < 0.3
        ? 'black'
        : 'tan';
};
var toneOf = (e) => (e.build && e.build.tone) || bc(e.model, e.parts);
var uu = {
  midsole: 'W',
  sidewall: 'V',
  arch: 'G',
  cushion_insert: 'F',
  heel_cushion: 'F',
  forefoot_cushion: 'F',
};
function solePartsForTone(e) {
  let t = dr(e.model),
    o = TONES[t][toneOf(e)] || TONES[t].black,
    s = t === 'dress' && ['studded', 'commando'].includes((e.build || {}).sole),
    a = {};
  for (let r of SOLE) {
    let i = e.parts[r];
    if (i)
      if (t === 'dress') {
        if (/cushion/.test(r)) continue;
        let c =
          ['outsole_tread', 'rubber'].includes(r) ||
          (r === 'forefoot_outsole' && (e.build || {}).sole !== 'leather');
        a[r] = {
          c: c && !s ? o.H : r === 'outsole' || r === 'forefoot_outsole' || c ? o.O : o.W,
          m: c || (s && r !== 'midsole') ? 'rubber' : 'sole_leather',
        };
      } else {
        let c = o[uu[r] || 'O'];
        c &&
          (a[r] = {
            c,
            m: i.m,
          });
      }
  }
  let n = e.parts.emblem;
  if (n) {
    let r = n.c0 || n.c;
    a.emblem =
      n.m !== 'metal'
        ? {
            ...n,
            c: o.E,
          }
        : {
            ...n,
            c0: r,
            c: toneOf(e) === 'tan' ? '#4d2d12' : r,
          };
  }
  return a;
}
var toneWhole = (e) => {
  let t = solePartsForTone(e);
  return (
    !Object.keys(e.alt || {}).some((o) => t[o]) &&
    Object.keys(t).every(
      (o) =>
        o === 'emblem' || !e.parts[o] || (e.parts[o].c || '').toLowerCase() === (t[o].c || '').toLowerCase(),
    )
  );
};
var toneNote = (e, t, o = '') =>
  (t === 'tan' &&
    dr(e.model) === 'dress' &&
    {
      half: 'Natural tan leather, black rubber grip',
      leather: 'Natural tan leather, black rubber heel tip',
    }[(e.build || {}).sole]) ||
  o;
function fillParts(e, t) {
  if (!modelById[e.model]) return e.parts;
  let o = partsOf(e.model),
    s = o.filter((i) => !e.parts[i]),
    a = t ? Object.keys(e.parts).filter((i) => !o.includes(i)) : [];
  if (!s.length && !a.length) return e.parts;
  let n = s.length ? partsForLook(e.model, e.look || 0, o) : {},
    r = {};
  for (let i of o)
    r[i] = e.parts[i] || clone(i === 'quarter' && e.parts.upper_body ? e.parts.upper_body : n[i]);
  if (!t) for (let i in e.parts) r[i] || (r[i] = e.parts[i]);
  return r;
}
function tidyDesign(e, t) {
  if (e && isBeltModel(e.model)) return wc(e, t);
  if (
    (e && e.alt && (e = pu(e, t)),
    !e || !e.parts || !(findModel(e.model) || {}).build || !findModel(e.model).build.includes('tone'))
  )
    return e;
  if (!(t ? free() : !!e.free)) {
    let s = applyTone(e, t);
    return (s.free && delete s.free, s);
  }
  if (e.free) {
    let s = findModel(e.model).build,
      a = {
        ...e.build,
        tone: toneOf(e),
        ...(s.includes('clip')
          ? {
              clip: e.build.clip || 'turn',
            }
          : {}),
      };
    return {
      ...e,
      parts: t ? fixHardware(e.model, fillParts(e, t)) : fillParts(e, t),
      build: a,
    };
  }
  return yc(applyTone(e, t));
}
function pu(e, t) {
  let o = partsOf(e.model),
    s = {};
  for (let r in e.alt) {
    let i = e.alt[r];
    if (!i || !e.parts[r] || (t && (!o.includes(r) || !colourable(e.model, r)))) continue;
    let c = {};
    for (let h of slotsFor(e.model, r).slice(1))
      i[h] &&
        i[h].c &&
        (c[h] =
          t && isClip(e.model, r)
            ? {
                c: ji(i[h].c),
                m: 'metal',
                g: 'polished',
              }
            : t && isVelcro(e.model, r)
              ? {
                  c: Fi(e.model, r, i[h].c)[1],
                  m: 'velcro',
                }
              : i[h]);
    Object.keys(c).length && (s[r] = c);
  }
  if (sameJson(s, e.alt)) return e;
  let { alt: a, ...n } = e;
  return Object.keys(s).length
    ? {
        ...n,
        alt: s,
      }
    : n;
}
var yc = (e) => ({
  ...e,
  parts: followParts(e, lookSimple(e.model, e.look).parts),
  free: 1,
});
var wc = (e, t) => {
  let { alt: o, ...s } = e,
    a = buildOpts(e.model, 'clip').map((i) => i[0]),
    n = buildOpts(e.model, 'strap').map((i) => i[0]),
    r = e.build || {};
  return {
    ...s,
    parts: t ? fixHardware(e.model, fillParts(e, t)) : fillParts(e, t),
    build: {
      clip: a.includes(r.clip) ? r.clip : a[0],
      strap: n.includes(r.strap) ? r.strap : 'stitch',
    },
    text: (e.text || []).map(({ shoe: i, ...c }) => c),
  };
};
function applyTone(e, t) {
  if (isBeltModel(e.model)) return wc(e, t);
  let o = {
    ...e.build,
    tone: toneOf(e),
  };
  if (t) {
    let a = buildOpts(e.model, 'tone').map((n) => n[0]);
    a.includes(o.tone) || (o.tone = o.tone === 'white' && a.includes('tan') ? 'tan' : a[0] || 'black');
  }
  !o.clip && findModel(e.model).build.includes('clip') && (o.clip = 'turn');
  let s = {
    ...e,
    parts: t ? fixHardware(e.model, fillParts(e, t)) : fillParts(e, t),
    build: o,
  };
  return {
    ...s,
    parts: {
      ...s.parts,
      ...solePartsForTone(s),
    },
  };
}
var partName = (e, t) => {
  let o = findModel(e);
  return (o && o.labels && o.labels[t]) || (PARTS[t] && PARTS[t][0]) || t;
};
var partClass = (e, t) => {
  let o = findModel(e) || {};
  if (o.fit && o.fit[t]) return o.fit[t];
  let s = PARTS[t] ? PARTS[t][2] : 'up';
  if (o.fam === 'dress') {
    if (t === 'metallic' || t === 'eyelets') return 'metal';
    if (t === 'rubber') return 'rub';
    if (FIT[s + 'd']) return s + 'd';
  }
  return s;
};
function fits(e, t) {
  let o = state.limits[e] && state.limits[e][t] && state.limits[e][t].mats,
    s = allFits(e, t);
  return (o ? s.filter((a) => o.includes(a)) : s).filter((a) => !(state.mats[a] && state.mats[a].off));
}
var allFits = (e, t) => {
  let o = FIT[partClass(e, t)] || FIT.up,
    s = ownMats()
      .filter((a) => o.includes(a.base))
      .map((a) => a.id);
  return s.length ? [...o, ...s] : o;
};
var ownMats = () =>
  Object.entries(state.mats)
    .filter(([, e]) => e && e.own)
    .map(([e, t]) => ({
      id: e,
      ...t,
    }));
var mu = (e) => {
  let t = e && state.mats[e.m];
  if (!t || !t.own) return e;
  let o = {
    ...e,
    m: t.base,
    g: t.bg || void 0,
  };
  return (
    !(e.pt && e.pt.id && e.pt.id !== 'none') &&
      t.tex &&
      (o.pt = {
        id: 'art',
        src: t.tex,
        s: t.sc || 0.6,
        r: 0,
        a: 1,
      }),
    o
  );
};
var materialOf = (e) => {
  let t = state.mats[e] && state.mats[e].own,
    o = t
      ? {
          n: 'Own material',
          s: 'Our own material',
          up: 0,
        }
      : MATERIALS[e] || {
          n: e,
          s: '',
          up: 0,
        },
    s = state.mats[e] || {};
  return {
    ...o,
    ...s,
    up: s.up ?? o.up,
  };
};
var chargeTable = () => state.settings.charges;
var looksOf = (e) => {
  let t = looksByModel[e] ||
      (state.extra.find((s) => s.id === e) || {}).looks || [
        {
          n: 'Standard',
          r: {},
        },
      ],
    o = (state.models[e] || {}).lookNames;
  return o
    ? t.map((s, a) =>
        o[a]
          ? {
              ...s,
              n: o[a],
            }
          : s,
      )
    : t;
};
var PATINA = {
  on: !1,
  c: '#1a0b05',
  s: 0.85,
  z: {
    toe: 1,
    heel: 0.8,
    low: 0.35,
    edge: 0.5,
  },
  cloud: 0.5,
};
var Bi = (e) => (modelById[e] || {}).def || {};
var Ha = null;
var cached = (e, t) => {
  let o = [state.models, state.extra, state.maps, state.limits];
  return (
    (!Ha || Ha.w.some((s, a) => s !== o[a])) &&
      (Ha = {
        w: o,
        m: {},
      }),
    Ha.m[e] || (Ha.m[e] = t())
  );
};
var lookSimple = (e, t = 0) => cached('s' + e + t, () => applyTone(buildLook(e, t), 1));
var lookFree = (e, t = 0) =>
  cached('f' + e + t, () => {
    let o = lookSimple(e, t);
    return (findModel(e) || {}).build && findModel(e).build.includes('tone')
      ? yc(o)
      : {
          ...o,
          free: 1,
        };
  });
var newDesign = (e, t = 0) => clone(free() ? lookFree(e, t) : lookSimple(e, t));
var startingDesign = (e) => (e.free ? lookFree : lookSimple)(e.model, e.look);
function buildLook(e, t = 0) {
  let o = looksOf(e)[t] || looksOf(e)[0],
    s = state.extra.find((r) => r.id === e),
    a;
  if (s) {
    a = {};
    for (let r of s.parts) {
      let i = PARTS[r] ? PARTS[r][2] : 'up';
      a[r] = {
        c: (s.cols && s.cols[r]) || (['out', 'mid', 'wall'].includes(i) ? '#f1efe8' : '#c9ccd1'),
        m: (FIT[i] || FIT.up)[0],
      };
    }
  } else a = partsForLook(e, t, partsOf(e));
  return {
    v: 1,
    id: null,
    model: e,
    look: t,
    name: '',
    parts: a,
    patina: {
      ...clone(PATINA),
      ...clone(o.patina || {}),
    },
    polish: !!o.polish,
    build: isBeltModel(e)
      ? {
          clip: o.clip || lu(e),
          strap: o.strap || 'stitch',
        }
      : {
          sole: o.sole || Bi(e).sole || 'half',
          welt: o.welt || Bi(e).welt || 'city',
          heel: o.heel || 'standard',
          toe: o.toe || 'medallion',
          trim: o.trim || Bi(e).trim || 'tassel',
          ...(((findModel(e) || {}).build || []).includes('clip')
            ? {
                clip: o.clip || 'turn',
              }
            : {}),
          ...(((findModel(e) || {}).build || []).includes('tone')
            ? {
                tone: o.tone || (o.plain ? (dr(e) === 'sneaker' ? 'tan' : 'black') : bc(e, a)),
              }
            : {}),
        },
    text: [],
  };
}
var gu = ['up', 'upd', 'ov', 'ovd', 'soft', 'softd', 'tassel'];
var canBurn = (e, t, o) =>
  (findModel(e) || {}).fam === 'dress' &&
  o &&
  o.m === 'leather' &&
  (!o.g || o.g === 'smooth' || o.g === 'grained') &&
  !(o.pt && o.pt.id !== 'none') &&
  gu.includes(partClass(e, t));
var bu = (e, t) =>
  '#' +
  hexToRgb(e)
    .map((o) =>
      Math.round(o * t)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
var ic = (e) => {
  let [t, o, s] = hexToRgb(e);
  return (t * 0.3 + o * 0.59 + s * 0.11) / 255;
};
function followParts(e, t) {
  if (isBeltModel(e.model))
    return {
      ...e.parts,
    };
  let o = {},
    s = e.parts.lining,
    a = (findModel(e.model) || {}).type !== 'slippers',
    n = a ? s : e.parts.insole,
    r = (t || {})[a ? 'lining' : 'insole'];
  for (let i in e.parts) {
    let c = e.parts[i],
      h = trail(e.model, i, !1),
      f = h && e.parts[h[0]];
    (a && s && FOLLOW.includes(i)
      ? (c = s)
      : i === 'insole_logo' && a && n && r && r.c !== n.c
        ? (c = {
            ...c,
            c: ic(n.c) > 0.42 ? '#3a2a1c' : '#e3c48f',
          })
        : f &&
          sameJson(c, t[i]) &&
          !sameJson(f, t[h[0]]) &&
          (c =
            h[1] === 'all'
              ? {
                  ...f,
                }
              : {
                  ...c,
                  c:
                    h[1] === 'deep'
                      ? bu(f.c, 0.5)
                      : h[1] === 'read'
                        ? ic(f.c) > 0.42
                          ? '#3a2a1c'
                          : '#efe4d0'
                        : f.c,
                }),
      (o[i] = c));
  }
  return o;
}
function toView(e) {
  e = tidyDesign(e);
  let t = (n) => {
      let r = sideParts(e, n),
        i = e.free
          ? r
          : followParts(
              {
                ...e,
                parts: r,
              },
              lookSimple(e.model, e.look).parts,
            ),
        c = {};
      for (let h in i) {
        let f = mu(
          e.hot === h
            ? {
                c: '#ff2e63',
                m: i[h].m,
              }
            : i[h],
        );
        c[h] =
          canBurn(e.model, h, f) && e.hot !== h
            ? {
                ...f,
                pa: 1,
              }
            : f;
      }
      return c;
    },
    o = t('Lo');
  if (!e.alt)
    return {
      ...e,
      parts: o,
    };
  let s = (n, r) => {
      let i = {};
      for (let c in r) hasSides(e.model, c) && !sameJson(n[c], r[c]) && (i[c] = r[c]);
      return i;
    },
    a = t('Ro');
  return {
    ...e,
    parts: o,
    inner: s(o, t('Li')),
    other: {
      parts: a,
      inner: s(a, t('Ri')),
    },
  };
}
var sameJson = (e, t) => JSON.stringify(e) === JSON.stringify(t);
function changed(e) {
  let t = startingDesign(e),
    o = [];
  for (let s in e.parts)
    colourable(e.model, s, !!e.free) &&
      here(e, s) &&
      t.parts[s] &&
      ((e.alt || {})[s] || !sameJson(e.parts[s], t.parts[s])) &&
      o.push(s);
  return o;
}
var isReady = (e) => {
  let t = tidyDesign(e),
    o = startingDesign(t);
  return (
    !t.alt &&
    !changed(t).length &&
    !t.text.length &&
    yu(t.build, o.build) &&
    sameJson(t.patina, o.patina) &&
    t.polish === o.polish
  );
};
var yu = (e, t) => Object.keys(t).every((o) => e[o] === t[o]);
var roundPrice = (e) => Math.round(e / 10) * 10;
var xu = {
  dress: ['leather', 'suede', 'sole_leather'],
  sneaker: ['leather'],
  belt: ['leather', 'suede'],
};
var materialCost = (e, t, o) => {
  let s = materialOf(o.m),
    a = PARTS[t] ? PARTS[t][3] : 0.5,
    n = (xu[(findModel(e) || {}).fam] || []).includes(o.m),
    r = (s.g || []).find((i) => i[0] === o.g);
  return ((n ? 0 : s.up) + (r ? r[2] : 0)) * a;
};
function price(e) {
  let t = tidyDesign(e),
    o = findModel(t.model),
    s = startingDesign(t),
    a = chargeTable(),
    n = [],
    r = (h, f, u, d) => {
      ((u = roundPrice(u)),
        u > 0 &&
          n.push({
            k: h,
            label: f,
            v: u,
            part: d,
          }));
    };
  for (let h in t.parts) {
    if (!colourable(t.model, h, !!t.free) || !here(t, h)) continue;
    let f = versions(t, h),
      u = t.parts[h],
      d = s.parts[h] || u,
      l = partName(t.model, h),
      b = slotsFor(t.model, h).length,
      p = (_) => _.pt && _.pt.id && _.pt.id !== 'none',
      m = f.map((_) => _.p);
    r(
      'Materials',
      l + ': ' + [...new Set(m.map(matLabel))].join(' and '),
      f.reduce((_, O) => _ + materialCost(t.model, h, O.p) * O.at.length, 0) / b -
        materialCost(t.model, h, d),
      h,
    );
    let w = m.filter(p),
      C = p(d);
    if (w.length && !C) {
      let art = (O) => O.pt.id === 'art' && !textureOf(O.pt),
        _ = w.some(art);
      r(
        'Patterns and artwork',
        l + ': ' + patternLabel((_ ? w.find(art) : w[0]).pt),
        _ ? a.artwork : a.pattern,
        h,
      );
    }
    m.some((_) => _.gr && _.gr.c) &&
      !(d.gr && d.gr.c) &&
      r('Patterns and artwork', l + ': gradient', a.gradient, h);
    let y = ((state.limits[t.model] || {})[h] || {}).fee;
    y && ((t.alt || {})[h] || !sameJson(u, d)) && r('Parts', l + ': your own choice', y, h);
  }
  if (o.fam === 'dress') {
    let h = (f) => (f && f.on ? (f.s > 0.62 ? a.patina.dark : a.patina.light) : 0);
    (r('Finish', 'Hand burnish, ' + (t.patina.s > 0.62 ? 'dark' : 'light'), h(t.patina) - h(s.patina)),
      t.polish && !s.polish && r('Finish', 'Extra toe polish', a.polish));
  }
  for (let h of o.build || []) {
    let f = a[h] || {},
      u = buildVal(t.model, h, t.build[h]);
    r('Build', buildName(t.model, h) + ': ' + u, (f[t.build[h]] || 0) - (f[s.build[h]] || 0));
  }
  for (let h of t.text) {
    let f = h.kind === 'art' || h.kind === 'mark' || h.kind === 'amp';
    (!h.value && !f) ||
      r(
        'Personalisation',
        (f ? (h.kind === 'art' ? 'Your logo or artwork' : 'House mark') : '\u201C' + h.value + '\u201D') +
          ', ' +
          placeText(h).toLowerCase(),
        (f ? a.logo : a.text) + materialOf(h.fin).up,
      );
  }
  let i = n.reduce((h, f) => h + f.v, 0),
    c = {};
  return (
    n.forEach((h) => {
      c[h.k] = (c[h.k] || 0) + h.v;
    }),
    {
      base: o.price,
      extra: i,
      total: o.price + i,
      lines: n,
      groups: Object.entries(c).map(([h, f]) => ({
        k: h,
        v: f,
      })),
    }
  );
}
var matLabel = (e) => {
  let t = materialOf(e.m),
    o = (t.g || []).find((s) => s[0] === e.g);
  return o && o !== t.g[0]
    ? o[1] + ' ' + (/leather$/i.test(t.n) && e.m === 'leather' ? 'leather' : t.n.toLowerCase())
    : t.n;
};
/** A picture the shop offers as a pattern, not one the customer brought. */
var textureOf = (e) => (e && e.id === 'art' && state.textures.find((t) => t.src === e.src)) || null;
var patternLabel = (e) =>
  !e || !e.id || e.id === 'none'
    ? ''
    : e.id === 'art'
      ? (textureOf(e) || { name: 'your artwork' }).name
      : (PATTERNS.find((t) => t[0] === e.id) || ['', ''])[1].toLowerCase();
var SIZES = [
  [6, 40, 7, 24.6],
  [6.5, 40.5, 7.5, 25],
  [7, 41, 8, 25.4],
  [7.5, 41.5, 8.5, 25.9],
  [8, 42, 9, 26.3],
  [8.5, 42.5, 9.5, 26.7],
  [9, 43, 10, 27.1],
  [9.5, 43.5, 10.5, 27.6],
  [10, 44, 11, 28],
  [10.5, 44.5, 11.5, 28.4],
  [11, 45, 12, 28.8],
  [11.5, 45.5, 12.5, 29.3],
  [12, 46, 13, 29.7],
];
var unit = (e, t = 1) => (isBeltModel(e) ? (t === 1 ? 'belt' : 'belts') : t === 1 ? 'pair' : 'pairs');
var Tu = {
  side_lat: [44, 11],
  side_med: [44, 11],
  heel: [22, 8],
  toe: [26, 12],
  sole_edge: [34, 8],
  insole: [31, 11],
  strap: [66, 15],
  strap_in: [62, 10],
};
function spec(e, t) {
  let o = tidyDesign(t.design),
    s = findModel(o.model),
    a = new Set(changed(o)),
    n = isBeltModel(o.model),
    r = shown(o.model, !!o.free).filter((d) => o.parts[d] && here(o, d)),
    i = (d) => (o.parts[d] ? materialOf(o.parts[d].m).n : 'Standard'),
    c = r
      .flatMap((d) =>
        versions(o, d).map((l) => ({
          id: d,
          ...l,
        })),
      )
      .map(({ id: d, p: l, where: b }, p) => {
        let [m, w, C] = hexToRgb(l.c);
        return {
          no: p + 1,
          component: partName(o.model, d) + (b ? ', ' + b : ''),
          part: partName(o.model, d),
          id: d,
          ...(b
            ? {
                where: b,
              }
            : {}),
          group: groupName(
            o.model,
            (PARTS[d] || [])[1],
            (GROUPS.find((y) => y[0] === (PARTS[d] || [])[1]) || ['', 'Other'])[1],
          ),
          material: materialOf(l.m).n,
          grain: ((materialOf(l.m).g || []).find((y) => y[0] === l.g) || [])[1] || '',
          colour: {
            name: hueName(o.model, d, l),
            hex: l.c.toUpperCase(),
            rgb: [m, w, C],
          },
          gradient:
            l.gr && l.gr.c
              ? {
                  to: l.gr.c.toUpperCase(),
                  direction: l.gr.d || 'x',
                  middle: l.gr.mid ?? 0.5,
                }
              : null,
          pattern:
            l.pt && l.pt.id && l.pt.id !== 'none'
              ? {
                  type:
                    l.pt.id === 'art'
                      ? (textureOf(l.pt) || { name: 'Customer artwork' }).name
                      : (PATTERNS.find((y) => y[0] === l.pt.id) || [])[1],
                  file: l.pt.src || null,
                  scale: l.pt.s || 1,
                  rotation: l.pt.r || 0,
                  colours: (l.pt.c || []).map((y) => y.toUpperCase()),
                  placement: l.pt.once ? 'Placed once' : 'Repeat',
                }
              : null,
          finish: {
            roughness: l.r ?? null,
            gloss: l.l ?? null,
            texture_scale: l.t ?? 1,
            metallic: l.k ?? null,
          },
          logo: l.mark || null,
          changed: a.has(d),
        };
      }),
    h = toView(o).parts,
    f = partsOf(o.model)
      .filter((d) => trail(o.model, d, !!o.free) && h[d] && h[d].c)
      .map(
        (d) =>
          `${partName(o.model, d)} ${colourName(h[d].c, h[d].m === 'metal').toLowerCase()} ${h[d].c.toUpperCase()}`,
      ),
    u = {};
  for (let d of s.build || [])
    u[d] = {
      label: buildName(o.model, d),
      value: d === 'tone' && o.free && !toneWhole(o) ? 'Own colours' : buildVal(o.model, d, o.build[d]),
      code: o.build[d],
    };
  return {
    document: 'Danny & Jones production sheet',
    version: 1,
    order: e.id,
    item: t.ref,
    ordered: new Date(e.at).toISOString(),
    customer: e.customer && {
      name: e.customer.name,
      city: e.ship && e.ship.city,
    },
    shoe: {
      model: s.name,
      number: s.no,
      starting_look: (looksOf(o.model)[o.look] || {}).n,
      design_name: o.name || '',
      design_reference: o.id || t.ref,
    },
    size: {
      uk: t.size,
      eu: (SIZES.find((d) => d[0] === +t.size) || [])[1],
      us: (SIZES.find((d) => d[0] === +t.size) || [])[2],
      width: t.width,
      pairs: t.qty,
      text: n ? `${t.size} inch, ${t.width} mm` : `UK ${t.size}  ${t.width}`,
      sub: n
        ? `${Math.round(t.size * 2.54)} cm waist   ${t.qty} ${unit(o.model, t.qty)}`
        : `EU ${(SIZES.find((d) => d[0] === +t.size) || [])[1]}   US ${(SIZES.find((d) => d[0] === +t.size) || [])[2]}   ${t.qty} ${unit(o.model, t.qty)}`,
    },
    belt: n,
    build: u,
    outsole: n ? '' : u.sole ? u.sole.value : i('outsole') + ', standard for this model',
    midsole: u.welt ? u.welt.value + ' welt' : i('midsole') + ', standard for this model',
    sole_colour: u.tone
      ? o.free && !toneWhole(o)
        ? 'Own colours, each layer as listed under Parts'
        : toneNote(o, o.build.tone, u.tone.value)
      : '',
    inside: n
      ? 'Leather lining, painted edge.'
      : o.free
        ? 'Each layer as listed under Parts.'
        : (o.parts.lining && s.type !== 'slippers'
            ? 'Standard layers. Sock liner and padding in the lining material and colour.'
            : 'Standard layers.') + (f.length ? ` Small pieces: ${f.join(', ')}.` : ''),
    pair: n
      ? 'One piece'
      : twoShoes(o)
        ? 'The left and the right shoe are made differently. Check the place of each part.'
        : o.alt
          ? 'The outer and the inner side are made differently. Both shoes are the same.'
          : 'Both shoes are the same.',
    components: c,
    finishes: {
      dress: s.fam === 'dress',
      hand_burnish:
        o.patina.on && s.fam === 'dress'
          ? {
              colour: o.patina.c.toUpperCase(),
              strength: o.patina.s > 0.62 ? 'Dark' : 'Light',
              areas: o.patina.z,
            }
          : null,
      toe_polish: s.fam === 'dress' && o.polish,
    },
    personalisation: o.text
      .filter((d) => d.value || d.kind === 'art' || d.kind === 'mark' || d.kind === 'amp')
      .map((d) => ({
        type: {
          name: 'Name',
          initials: 'Initials',
          text: 'Text',
          art: 'Customer artwork',
          mark: 'House logo',
          amp: 'House ampersand',
        }[d.kind],
        text: d.value || '',
        typeface: (FONTS.find((l) => l[0] === d.font) || ['', ''])[1],
        colour: (d.c || '').toUpperCase(),
        method: materialOf(d.fin).n,
        position: placeText(d, 1),
        shoe: d.shoe ? (d.shoe === 'L' ? 'Left shoe' : 'Right shoe') : 'Both shoes',
        area_mm: d.place === 'free' ? d.mm || null : Tu[d.place],
        spot: d.place === 'free' ? d.at || null : void 0,
        size: d.size || 1,
        offset: [d.x || 0, d.y || 0],
        rotation: d.rot || 0,
        file: d.src || null,
      })),
    workshop_note: t.note || '',
    artwork_files: [
      ...new Set(
        [
          ...o.text.map((d) => d.src),
          ...[...Object.values(o.parts), ...Object.values(o.alt || {}).flatMap((d) => Object.values(d))].map(
            (d) => d.pt && d.pt.src,
          ),
        ].filter(Boolean),
      ),
    ],
    configuration: o,
  };
}
var PATCOL = {
  camo: ['#4a5539', '#7a6a42', '#2c3226'],
  digital: ['#5b6470', '#8b9097', '#2a3038'],
  leopard: ['#17100b', '#8a5a2b'],
  python: ['#2a1d14', '#a97c4c', '#5b4330'],
  triangles: ['#1746b0', '#ff8a1f', '#17181a'],
  floral: ['#c2453a', '#1f4a35', '#e0a93f'],
  abstract: ['#17181a', '#8b9097', '#d1a448'],
  terrazzo: ['#c2453a', '#1f4a35', '#17181a'],
  check: ['#17181a'],
  zebra: ['#17181a'],
  carbon: ['#2e3035'],
  monogram: ['#c79a5a'],
  herringbone: ['#17181a'],
  houndstooth: ['#17181a'],
  stripes: ['#17181a'],
  halftone: ['#17181a'],
};
var Ec = {
  beltdj: {
    az: 174,
    el: 6,
    min: 0.84,
    pad: 1.45,
    mix: 0.55,
    tight: 1,
    half: !1,
  },
  belt: {
    az: 172,
    el: 9,
    min: 0.26,
    pad: 1.75,
    mix: 0,
    tight: 1,
    half: !1,
  },
  monk: {
    az: 152,
    el: 34,
    min: 0.42,
    pad: 1.5,
    mix: 0.1,
    tight: 1,
  },
  valencia: {
    az: 176,
    el: 12,
    min: 0.38,
    pad: 1.7,
    mix: 0.08,
    tight: 1,
  },
  octavian: {
    az: 170,
    el: 14,
    min: 0.42,
    pad: 1.3,
    mix: 0.1,
    tight: 1,
  },
  threestrap: {
    az: 150,
    el: 40,
    min: 0.42,
    pad: 1.6,
    mix: 0.1,
    tight: 1,
  },
};
var vl = {
  beltdj: {
    upper_body: {
      az: 168,
      el: 9,
      min: 0.8,
      half: !1,
    },
    lining: {
      az: 180,
      el: 46,
      min: 0.8,
      half: !1,
    },
    collar: {
      az: 172,
      el: 34,
      min: 0.72,
      half: !1,
    },
    stitching: {
      az: 190,
      el: 8,
      min: 0.6,
      half: !1,
    },
    insole_logo: {
      az: 180,
      el: 40,
      min: 0.42,
      pad: 2,
      mix: 0,
      tight: 1,
      half: !1,
    },
  },
};
var $c = {
  upper_body: {
    az: 162,
    el: 13,
    min: 0.7,
    half: !1,
  },
  lining: {
    az: 180,
    el: 27,
    min: 0.72,
    half: !1,
  },
  collar: {
    az: 166,
    el: 44,
    min: 0.5,
    half: !1,
  },
  stitching: {
    az: 160,
    el: 12,
    min: 0.5,
    half: !1,
  },
  overlays: {
    az: 192,
    el: 12,
    min: 0.32,
    pad: 1.9,
    mix: 0,
    tight: 1,
    half: !1,
  },
  tongue_label: {
    az: 172,
    el: 9,
    min: 0.26,
    pad: 1.9,
    mix: 0,
    tight: 1,
    half: !1,
  },
  perforations: {
    az: 176,
    el: 9,
    min: 0.3,
    pad: 1.5,
    mix: 0,
    tight: 1,
    half: !1,
  },
  insole_logo: {
    az: 180,
    el: 27,
    min: 0.3,
    pad: 2.3,
    mix: 0,
    tight: 1,
    half: !1,
  },
};
var camOf = (e, t) => {
  if (e === 'belt' && $c[t]) return $c[t];
  if (vl[e] && vl[e][t]) return vl[e][t];
  if (Ec[e] && (t === 'lace_locks' || t === 'eyelets')) return Ec[e];
  let o = (PARTS[t] || [])[4] || {},
    s = (findModel(e) || {}).type === 'slippers';
  return t === 'lining' && !s
    ? {
        az: 236,
        el: 56,
        half: !1,
        min: 0.5,
        pad: 1,
        open: 1,
      }
    : !s || !o.ex
      ? o
      : t === 'lining'
        ? {
            az: 222,
            el: 30,
            half: !1,
            open: 1,
          }
        : ['insole', 'sock_liner'].includes(t)
          ? {
              az: 164,
              el: 52,
              half: !1,
              open: 1,
            }
          : o;
};

/* ------------------------------------------------------------------ */
/* Database hook-up                                                    */
/* ------------------------------------------------------------------ */

/**
 * Load the shop-wide tables that live in MongoDB.
 * materials: { leather: { n, s, up, g, off }, ... }   charges: extra prices per option
 * The shop's own materials also carry { own, base, tex, sc }: a picture laid over a base material.
 * textures: [{ name, src, off }], pictures of the shop that customers may use as a pattern
 */
export function configure({ materials, charges, textures }) {
  if (materials) {
    for (const key of Object.keys(MATERIALS)) delete MATERIALS[key];
    Object.assign(MATERIALS, materials);
  }
  const mats = {};
  for (const [id, m] of Object.entries(MATERIALS)) {
    if (m.own) mats[id] = { ...m };
    else if (m.off) mats[id] = { off: true };
  }
  state = {
    ...state,
    mats,
    models: {},
    textures: textures || state.textures,
    settings: { ...state.settings, charges: charges || state.settings.charges },
  };
}

/**
 * Make one product the active one. A product points at a 3D model through
 * `model` (mesh id). Two products may share a mesh and differ in name, price and
 * looks. Everything in this module is synchronous, so callers activate a product
 * and compute straight away.
 */
export function useProduct(product) {
  const id = product.model;
  const spec = {
    ...product.engine,
    id,
    type: product.type,
    price: product.price,
    name: product.name,
    short: product.short || product.name,
    nick: product.nick || product.name,
    no: product.sku,
    sizes: product.sizes,
    on: true,
  };
  if (product.widths && product.type === 'belts') spec.widths = product.widths;
  else delete spec.widths;
  modelList.length = 0;
  modelList.push(spec);
  modelById[id] = spec;
  looksByModel[id] = product.looks.map((l) => l.data);
  // A shoe from an uploaded 3D file brings its own list of parts and starting colours
  const file = spec.file;
  const map = file ? Object.fromEntries(file.map) : null;
  // A new object identity empties the per-model caches.
  state = {
    ...state,
    models: {},
    limits: { [id]: product.limits || {} },
    maps: file ? { [id]: map } : {},
    extra: file ? [{ ...spec, custom: 1, parts: [...new Set(Object.values(map))].filter(Boolean) }] : [],
  };
  return id;
}
export {
  newDesign,
  price,
  BUILD,
  FONTS,
  GROUPS,
  PARTS,
  PATTERNS,
  PATTERN_GROUPS,
  PLACES,
  PATCOL,
  VIEWS,
  camOf,
  partName,
  colourName,
  matLabel,
  patternLabel as patName,
  buildName,
  buildOpts,
  partsOf,
  shown,
  fits,
  toneOf,
  placeText,
  groupName,
  isClip,
  isVelcro,
  tapeList,
  isReady as isStandard,
  toView as toEngine,
  startingDesign as startOf,
  solePartsForTone as setTone,
  materialOf,
  spec,
  tidyDesign as tidy,
  CLIPC,
  MATERIALS,
  colourable,
  SOLE,
  textureOf,
  setAt,
  slotsFor as slotsOf,
  hasSides,
  FIT,
};
