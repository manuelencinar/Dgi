'use client'
// Kit de gráficos mobile-first (recharts). Una sola fuente de estilo para todos los gráficos:
//  · colores resueltos desde las variables del tema (JS, no var() en atributos SVG → sin
//    leyendas/barras negras) y reactivos al cambio claro/oscuro;
//  · ejes legibles en móvil (fuente 11, ancho fijo, nunca parten el número en dos líneas);
//  · leyenda propia con chips de color, unidad en una etiqueta y resumen de valores
//    visible sin necesidad de tooltip.
import { useEffect, useState } from 'react'
import { ResponsiveContainer } from 'recharts'

const FALLBACK_DARK = {
  positive: '#34d399', negative: '#f87171', warning: '#fbbf24', accent: '#818cf8',
  text: '#c8d0e0', textStrong: '#e0e8f0', textMuted: '#8090a8', textFaint: '#7482a0',
  grid: 'rgba(255,255,255,0.07)', surface: 'rgba(255,255,255,0.02)', surface2: 'rgba(255,255,255,0.04)',
  surface3: 'rgba(255,255,255,0.06)', bgElev: '#0b0f1a', borderStrong: 'rgba(255,255,255,0.10)',
  blue: '#60a5fa', purple: '#a78bfa', teal: '#2dd4bf', orange: '#fb923c',
}
const FALLBACK_LIGHT = {
  ...FALLBACK_DARK,
  positive: '#059669', negative: '#dc2626', warning: '#b45309', accent: '#4f46e5',
  text: '#1f2a3d', textStrong: '#0b1220', textMuted: '#51607a', textFaint: '#5d6b84',
  grid: 'rgba(15,23,42,0.10)', surface: '#ffffff', surface2: '#eef2f8', surface3: '#e3e9f2',
  bgElev: '#ffffff', borderStrong: 'rgba(15,23,42,0.16)',
  blue: '#2563eb', purple: '#7c3aed', teal: '#0d9488', orange: '#ea580c',
}
const VARS = {
  positive: '--positive', negative: '--negative', warning: '--warning', accent: '--accent',
  text: '--text', textStrong: '--text-strong', textMuted: '--text-muted',
  grid: '--border', surface: '--surface', surface2: '--surface-2', surface3: '--surface-3',
  bgElev: '--bg-elev', borderStrong: '--border-strong',
}

function readTheme() {
  const light = document.documentElement.getAttribute('data-theme') === 'light'
  const base = light ? FALLBACK_LIGHT : FALLBACK_DARK
  const cs = getComputedStyle(document.documentElement)
  const out = { ...base, light }
  for (const [k, v] of Object.entries(VARS)) {
    const val = cs.getPropertyValue(v).trim()
    if (val) out[k] = val
  }
  return out
}

// Colores del gráfico resueltos desde el tema + reacciona al cambio claro/oscuro.
export function useChartTheme() {
  const [t, setT] = useState({ ...FALLBACK_DARK, light: false })
  useEffect(() => {
    setT(readTheme())
    const mo = new MutationObserver(() => setT(readTheme()))
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => mo.disconnect()
  }, [])
  return t
}

export function useIsMobile(bp = 640) {
  const [m, setM] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${bp}px)`)
    const on = () => setM(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [bp])
  return m
}

// Props comunes de ejes/rejilla según tema y tamaño.
export function useAxes(opts = {}) {
  const c = useChartTheme()
  const mobile = useIsMobile()
  const tick = { fontSize: mobile ? 11 : 10.5, fill: c.textMuted, fontWeight: 500 }
  return {
    c, mobile,
    x: { tick, axisLine: { stroke: c.grid }, tickLine: false, tickMargin: 8, minTickGap: mobile ? 14 : 8 },
    y: { tick, axisLine: false, tickLine: false, width: opts.yWidth ?? (mobile ? 34 : 42), tickMargin: 4, allowDecimals: false },
    grid: { stroke: c.grid, strokeDasharray: '2 5', vertical: false },
    bar: { radius: [5, 5, 0, 0], maxBarSize: mobile ? 26 : 34 },
    margin: { top: 10, right: mobile ? 6 : 10, left: 0, bottom: 2 },
    cursor: { fill: c.surface2, opacity: 0.7 },
    tooltipWrap: { outline: 'none', zIndex: 20 },
  }
}

// ── Tarjeta de gráfico ──────────────────────────────────────────────────────
// title · unit (pill) · subtitle · legend · gráfico · resumen (valores del último periodo)
export function ChartFrame({ title, subtitle, unit, legend, summary, height, children, footer }) {
  return (
    <figure className="ck-frame" style={{ margin: 0 }}>
      <style>{`
        .ck-frame { background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 14px 14px 10px; min-width: 0; }
        .ck-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
        .ck-title { font-size: 13.5px; font-weight: 700; color: var(--text-strong); margin: 0; }
        .ck-pill { font-size: 10.5px; font-weight: 700; color: var(--text-muted); background: var(--surface-2); border: 1px solid var(--border); border-radius: 999px; padding: 2px 9px; white-space: nowrap; }
        .ck-sub { font-size: 12px; color: var(--text-muted); margin: 3px 0 0; line-height: 1.45; }
        .ck-legend { display: flex; flex-wrap: wrap; gap: 6px 14px; margin: 10px 0 2px; }
        .ck-chip { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; color: var(--text); }
        .ck-body { height: ${height?.desktop ?? 250}px; margin-top: 8px; }
        .ck-summary { display: flex; flex-wrap: wrap; gap: 4px 16px; padding-top: 10px; margin-top: 6px; border-top: 1px solid var(--border); }
        .ck-sum-item { font-size: 12px; color: var(--text-muted); }
        .ck-sum-item b { color: var(--text-strong); font-weight: 700; font-variant-numeric: tabular-nums; }
        .ck-foot { font-size: 11.5px; color: var(--text-muted); margin: 8px 0 0; }
        @media (max-width: 640px) {
          .ck-frame { padding: 14px 12px 10px; border-radius: 16px; }
          .ck-body { height: ${height?.mobile ?? 230}px; }
        }
      `}</style>
      <div className="ck-head">
        <h4 className="ck-title">{title}</h4>
        {unit ? <span className="ck-pill">{unit}</span> : null}
      </div>
      {subtitle ? <p className="ck-sub">{subtitle}</p> : null}
      {legend?.length ? <Legend items={legend} /> : null}
      <div className="ck-body"><ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer></div>
      {summary?.length ? (
        <figcaption className="ck-summary">
          {summary.map((s, i) => (
            <span key={i} className="ck-sum-item">
              {s.color ? <i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 3, background: s.color, marginRight: 6 }} /> : null}
              {s.label} <b>{s.value}</b>
            </span>
          ))}
        </figcaption>
      ) : null}
      {footer ? <p className="ck-foot">{footer}</p> : null}
    </figure>
  )
}

// Leyenda con chips de color real (no usa <Legend> de recharts: sin cuadrados negros).
export function Legend({ items }) {
  return (
    <div className="ck-legend" role="list">
      {items.map(it => (
        <span key={it.label} className="ck-chip" role="listitem">
          {it.kind === 'line'
            ? <i style={{ width: 16, height: 0, borderTop: `3px ${it.dashed ? 'dashed' : 'solid'} ${it.color}`, borderRadius: 2 }} />
            : <i style={{ width: 10, height: 10, borderRadius: 3, background: it.color }} />}
          {it.label}
        </span>
      ))}
    </div>
  )
}

// Tooltip estándar: título + filas {label, value, color}.
export function TipBox({ title, rows, note }) {
  return (
    <div style={{ background: 'var(--bg-elev)', border: '1px solid var(--border-strong)', borderRadius: 12, padding: '10px 12px', fontSize: 12.5, lineHeight: 1.55, boxShadow: '0 8px 28px rgba(0,0,0,0.28)', minWidth: 150, maxWidth: 240 }}>
      {title != null ? <p style={{ margin: '0 0 5px', fontWeight: 800, color: 'var(--text-strong)' }}>{title}</p> : null}
      {rows.filter(r => r && r.value != null).map((r, i) => (
        <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 16, alignItems: 'center' }}>
          <span style={{ color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            {r.color ? <i style={{ width: 8, height: 8, borderRadius: 3, background: r.color, display: 'inline-block' }} /> : null}{r.label}
          </span>
          <span style={{ color: r.valueColor || 'var(--text-strong)', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{r.value}</span>
        </div>
      ))}
      {note ? <p style={{ margin: '6px 0 0', color: 'var(--warning)', fontSize: 11.5 }}>{note}</p> : null}
    </div>
  )
}

// Cuadrícula responsive de gráficos (1 col móvil, n columnas escritorio).
export function ChartGrid({ children, cols = 3 }) {
  return (
    <div className="ck-grid">
      <style>{`
        .ck-grid { display: grid; grid-template-columns: 1fr; gap: 14px; }
        @media (min-width: 860px) { .ck-grid { grid-template-columns: repeat(${cols}, minmax(0, 1fr)); } }
      `}</style>
      {children}
    </div>
  )
}

// Para los gráficos de recharts que aún usan <Legend>: chips con color real y texto de 12 px.
//   <Legend content={legendContent} />
export function legendContent({ payload }) {
  if (!payload?.length) return null
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px', justifyContent: 'center', paddingTop: 8 }}>
      {payload.map((e, i) => (
        <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>
          {e.type === 'line'
            ? <i style={{ width: 16, height: 0, borderTop: `3px solid ${e.color}`, borderRadius: 2 }} />
            : <i style={{ width: 10, height: 10, borderRadius: 3, background: e.color }} />}
          {e.value}
        </span>
      ))}
    </div>
  )
}
