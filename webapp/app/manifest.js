// Manifest PWA → la app se puede instalar ("añadir a pantalla de inicio") con
// icono y arranque propios. Next 16 lo sirve en /manifest.webmanifest y añade el
// <link rel="manifest"> automáticamente.
export default function manifest() {
  return {
    name: 'EverDiv',
    short_name: 'EverDiv',
    description: 'Análisis de dividendos crecientes (DGI): screener, valoración, cartera, rankings y alertas.',
    id: '/',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#080b14',
    theme_color: '#080b14',
    lang: 'es',
    categories: ['finance', 'productivity'],
    // PNG obligatorios para Play/TWA (192, 512 y maskable 512); el SVG se conserva para navegadores.
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
      { src: '/icon-maskable.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' },
    ],
  }
}
