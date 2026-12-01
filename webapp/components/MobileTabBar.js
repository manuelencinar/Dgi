'use client'
// Barra de pestañas inferior (solo móvil, <760px) — da sensación de app nativa.
// Se monta en el layout raíz y solo aparece en las secciones de la app (no en landing,
// login, legal ni dashboard). "Más" abre una hoja con el resto de secciones.
import { useState, useEffect } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

const I = (d) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
)
const ICONS = {
  mercados: I(<><path d="M3 3v18h18" /><path d="M7 14l4-4 3 3 5-6" /></>),
  screener: I(<><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></>),
  cartera:  I(<><rect x="3" y="7" width="18" height="13" rx="2.5" /><path d="M8 7V5.5A1.5 1.5 0 019.5 4h5A1.5 1.5 0 0116 5.5V7" /><path d="M3 12.5h18" /></>),
  watchlist: I(<><path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z" /><circle cx="12" cy="12" r="2.8" /></>),
  mas:      I(<><circle cx="5" cy="12" r="1.3" /><circle cx="12" cy="12" r="1.3" /><circle cx="19" cy="12" r="1.3" /></>),
}

const TABS = [
  { href: '/mercados',  label: 'Mercados',  icon: 'mercados',  match: ['/mercados'] },
  { href: '/screener',  label: 'Screener',  icon: 'screener',  match: ['/screener', '/empresa'] },
  { href: '/cartera',   label: 'Cartera',   icon: 'cartera',   match: ['/cartera'] },
  { href: '/watchlist', label: 'Watchlist', icon: 'watchlist', match: ['/watchlist'] },
]

const MORE = [
  { href: '/novedades',             label: 'Novedades' },
  { href: '/aristocratas',          label: 'Rankings (Aristócratas, Caníbales…)' },
  { href: '/comparador',            label: 'Comparador' },
  { href: '/construir-cartera',     label: 'Construir cartera' },
  { href: '/calendario-dividendos', label: 'Calendario de dividendos' },
  { href: '/etfs',                  label: 'ETFs y Fondos' },
  { href: '/notificaciones',        label: 'Notificaciones' },
  { href: '/ajustes',               label: 'Ajustes' },
  { href: '/guias',                 label: 'Guías' },
]

// Rutas donde SÍ se muestra la barra (secciones de la app).
const SHOW = ['/novedades', '/mercados', '/screener', '/aristocratas', '/canibales', '/compounders',
  '/watchlist', '/comparador', '/cartera', '/empresa', '/fondo', '/etfs', '/ajustes', '/notificaciones',
  '/construir-cartera', '/calendario-dividendos']

const under = (path, base) => path === base || path.startsWith(base + '/')

export default function MobileTabBar() {
  const path = usePathname() || '/'
  const [more, setMore] = useState(false)
  useEffect(() => { setMore(false) }, [path])

  if (!SHOW.some(b => under(path, b))) return null

  const moreActive = MORE.some(m => under(path, m.href)) && !TABS.some(t => t.match.some(m => under(path, m)))

  return (
    <>
      <style>{`
        .mtb, .mtb-sheet, .mtb-scrim { display: none; }
        @media (max-width: 759px) {
          body { padding-bottom: calc(62px + env(safe-area-inset-bottom)); }
          .mtb {
            display: flex; position: fixed; left: 0; right: 0; bottom: 0; z-index: 60;
            background: var(--nav-bg); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
            border-top: 1px solid var(--border);
            padding: 6px 4px calc(6px + env(safe-area-inset-bottom));
          }
          .mtb a, .mtb button {
            flex: 1; display: flex; flex-direction: column; align-items: center; gap: 3px;
            font: inherit; font-size: 10.5px; font-weight: 600; letter-spacing: .01em;
            color: var(--text-faint); background: none; border: 0; padding: 4px 0; cursor: pointer;
            text-decoration: none; border-radius: 10px; min-height: 44px; justify-content: center;
          }
          .nav-burger { display: none !important; }   /* "Más" de la barra inferior sustituye a la hamburguesa */
          [data-cookie-notice] { bottom: calc(72px + env(safe-area-inset-bottom)) !important; }
          .mtb .on { color: var(--accent); }
          .mtb .on svg { transform: translateY(-1px); }
          .mtb-scrim { display: block; position: fixed; inset: 0; z-index: 61; background: rgba(0,0,0,.45); }
          .mtb-sheet {
            display: block; position: fixed; left: 0; right: 0; bottom: 0; z-index: 62;
            background: var(--bg-elev); border-top: 1px solid var(--border-strong);
            border-radius: 18px 18px 0 0; padding: 8px 14px calc(18px + env(safe-area-inset-bottom));
            animation: mtb-up .22s cubic-bezier(.2,.8,.2,1);
          }
          .mtb-sheet a {
            display: block; padding: 13px 8px; font-size: 15px; font-weight: 500;
            color: var(--text-strong); text-decoration: none; border-bottom: 1px solid var(--border);
          }
          .mtb-sheet a:last-child { border-bottom: 0; }
          .mtb-grip { width: 38px; height: 4px; border-radius: 4px; background: var(--border-strong); margin: 4px auto 8px; }
        }
        @keyframes mtb-up { from { transform: translateY(24px); opacity: .6 } to { transform: none; opacity: 1 } }
        @media (prefers-reduced-motion: reduce) { .mtb-sheet { animation: none } }
      `}</style>

      {more && <div className="mtb-scrim" onClick={() => setMore(false)} />}
      {more && (
        <div className="mtb-sheet" role="dialog" aria-label="Más secciones">
          <div className="mtb-grip" />
          {MORE.map(m => <Link key={m.href} href={m.href}>{m.label}</Link>)}
        </div>
      )}

      <nav className="mtb" aria-label="Navegación principal">
        {TABS.map(t => {
          const on = t.match.some(m => under(path, m))
          return (
            <Link key={t.href} href={t.href} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined}>
              {ICONS[t.icon]}<span>{t.label}</span>
            </Link>
          )
        })}
        <button type="button" className={moreActive || more ? 'on' : ''} onClick={() => setMore(o => !o)} aria-expanded={more}>
          {ICONS.mas}<span>Más</span>
        </button>
      </nav>
    </>
  )
}
