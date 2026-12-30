export default function manifest() {
  return {
    name: 'Danny & Jones', short_name: 'Danny & Jones', description: 'Custom shoes for men, designed in 3D', start_url: '/', display: 'standalone', background_color: '#ffffff', theme_color: '#ffffff', lang: 'en-IN',
    icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }],
  };
}
