'use client'
import { useState, useCallback, useRef, useEffect } from 'react'
import { useChartTheme } from '@/components/charts/kit'

const RANGES = [
  { id: '1M', label: '1M' },
  { id: '3M', label: '3M' },
  { id: '6M', label: '6M' },
  { id: '1A', label: '1A' },
  { id: '3A', label: '3A' },
  { id: '5A', label: '5A' },
]

const H = 240   // alto de los placeholders (cargando / sin datos)

function fmtPrice(v) {
  if (v == null) return '—'
  if (Math.abs(v) >= 10000) return v.toLocaleString('es-ES', { maximumFractionDigits: 0 })
  if (Math.abs(v) >= 1000)  return v.toLocaleString('es-ES', { maximumFractionDigits: 1 })
  return v.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function fmtDate(ts, range) {
  const d = new Date(ts * 1000)
  if (range === '1A' || range === '3A' || range === '5A') return d.toLocaleDateString('es-ES', { month: 'short', year: '2-digit' })
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
}

function buildLine(series, xOf, yOf) {
  return series.map((v, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(v).toFixed(1)}`).join(' ')
}

// Reconstruye el total return (dividendos reinvertidos) a partir del historial
// anual de dividendos. Cada dividendo anual se reparte en 4 pagos trimestrales
// aproximados (mar/jun/sep/dic) y se reinvierte sobre la serie de precios.
function buildTotalReturn(timestamps, closes, divHistory) {
  if (!Array.isArray(divHistory) || !divHistory.length || !closes.length) return null

  const t0 = timestamps[0]
  const tN = timestamps[timestamps.length - 1]

  const pays = []
  for (const h of divHistory) {
    const dps = Number(h?.dps)
    if (!dps || dps <= 0 || h?.year == null) continue
    for (const month of [2, 5, 8, 11]) {       // mar, jun, sep, dic (índice 0-based)
      const t = Math.floor(Date.UTC(h.year, month, 15) / 1000)
      if (t >= t0 && t <= tN) pays.push({ t, amt: dps / 4 })
    }
  }
  if (!pays.length) return null
  pays.sort((a, b) => a.t - b.t)

  let shares = 1, pi = 0
  const tr = []
  for (let i = 0; i < closes.length; i++) {
    while (pi < pays.length && pays[pi].t <= timestamps[i]) {
      if (closes[i] > 0) shares += shares * pays[pi].amt / closes[i]
      pi++
    }
    tr.push(shares * closes[i])
  }
  return tr
}

function buildArea(linePath, closes, xOf, baseY, left) {
  const lastX = xOf(closes.length - 1).toFixed(1)
  return `${linePath} L ${lastX},${baseY.toFixed(1)} L ${left.toFixed(1)},${baseY.toFixed(1)} Z`
}

// Divisa nativa de cada benchmark conocido (para convertirlo a la del fondo)
const BENCH_CCY = { '^GSPC': 'USD', 'URTH': 'USD', '^NDX': 'USD', '^STOXX': 'EUR', '^GDAXI': 'EUR', '^FTSE': 'GBP', '^N225': 'JPY' }

// Interpola una serie (srcTs, srcVals) en cada timestamp de targetTs (lineal).
function interpSeries(targetTs, srcTs, srcVals) {
  const pts = []
  for (let i = 0; i < srcTs.length; i++) if (srcVals[i] != null && srcVals[i] > 0) pts.push([srcTs[i], srcVals[i]])
  if (pts.length < 2) return null
  const at = ts => {
    if (ts <= pts[0][0]) return pts[0][1]
    if (ts >= pts[pts.length - 1][0]) return pts[pts.length - 1][1]
    let lo = 0, hi = pts.length - 1
    for (let k = 1; k < pts.length; k++) { if (pts[k][0] >= ts) { hi = k; lo = k - 1; break } }
    const [t0, v0] = pts[lo], [t1, v1] = pts[hi]
    return v0 + (v1 - v0) * ((ts - t0) / ((t1 - t0) || 1))
  }
  return targetTs.map(at)
}

// Convierte la serie del benchmark a otra divisa usando el FX histórico (mismo
// tipo de cambio de cada fecha), interpolado a los timestamps del benchmark.
function convertToCurrency(benchTs, benchCloses, fxTs, fxCloses) {
  const fxAt = interpSeries(benchTs, fxTs, fxCloses)
  if (!fxAt) return benchCloses
  return benchCloses.map((v, i) => (v != null && fxAt[i] != null) ? v * fxAt[i] : v)
}

// Superpone el benchmark sobre la serie del fondo: lo interpola en cada FECHA
// real del fondo y lo rebasea al primer precio del fondo → comparten punto de
// partida y la divergencia refleja el rendimiento relativo real.
function alignBenchmark(fundTs, fundCloses, benchTs, benchCloses) {
  if (!fundTs?.length || !fundCloses?.length) return null
  const benchAt = interpSeries(fundTs, benchTs, benchCloses)
  if (!benchAt) return null
  const base = benchAt[0]
  if (!base || base <= 0) return null
  const factor = fundCloses[0] / base
  return benchAt.map(v => v * factor)
}

function Chart({ data, range, showTR, avgCost }) {
  const c = useChartTheme()
  const [hover, setHover] = useState(null)
  const boxRef = useRef(null)
  // Ancho REAL del contenedor (px): el SVG se dibuja a tamaño real, sin escalar un viewBox
  // fijo (antes 800×200 → en móvil la letra salía a ~3 px y la altura a ~76 px).
  const [w, setW] = useState(320)
  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const on = () => setW(Math.max(240, Math.round(el.getBoundingClientRect().width)))
    on()
    const ro = new ResizeObserver(on)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const { timestamps: ts, closes, adjCloses, benchCloses, benchName } = data || {}
  if (!closes?.length) return (
    <div style={{ height: H, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <p style={{ color: 'var(--text-faintest)', fontSize: 12 }}>Sin datos</p>
    </div>
  )

  const small = w < 520
  const Hc = small ? 250 : 290
  const PAD = { top: 14, right: 14, bottom: 28, left: small ? 46 : 52 }
  const IW = w - PAD.left - PAD.right
  const IH = Hc - PAD.top - PAD.bottom
  const fs = small ? 11 : 11.5

  // Normaliza adjCloses para empezar en el mismo precio que closes
  // (así ambas líneas comparten origen y la divergencia = dividendos acumulados)
  const firstClose = closes[0]
  const firstAdj   = adjCloses?.[0] ?? firstClose
  const trSeries   = (adjCloses && showTR)
    ? adjCloses.map(v => v * firstClose / firstAdj)
    : null

  // Benchmark ya viene rebaseado al primer precio del fondo (misma escala)
  const benchSeries = benchCloses?.length ? benchCloses : null

  // Escala Y común a todas las series, con un 6 % de aire para que no pegue al borde
  const allValues = [...closes, ...(trSeries || []), ...(benchSeries || [])]
  const rawMin = Math.min(...allValues), rawMax = Math.max(...allValues)
  const pad6 = (rawMax - rawMin || 1) * 0.06
  const min = rawMin - pad6, max = rawMax + pad6
  const span = max - min || 1

  const xOf = i => PAD.left + (i / Math.max(1, closes.length - 1)) * IW
  const yOf = v => PAD.top + IH - ((v - min) / span) * IH
  const baseY = PAD.top + IH

  const priceUp    = closes[closes.length - 1] >= closes[0]
  const priceColor = priceUp ? c.positive : c.negative

  const priceLine = buildLine(closes, xOf, yOf)
  const priceArea = buildArea(priceLine, closes, xOf, baseY, PAD.left)

  const trLine = trSeries ? buildLine(trSeries, xOf, yOf) : null
  const trArea = trSeries ? buildArea(trLine, trSeries, xOf, baseY, PAD.left) : null

  const benchLine = benchSeries ? buildLine(benchSeries, xOf, yOf) : null
  const benchGain = benchSeries ? ((benchSeries[benchSeries.length - 1] / benchSeries[0]) - 1) * 100 : null

  // Línea horizontal del precio medio de compra del usuario (solo si está en rango visible)
  const showAvgCost = avgCost != null && avgCost >= rawMin && avgCost <= rawMax
  const avgCostY    = showAvgCost ? yOf(avgCost) : null

  const labelCount = small ? 3 : 5
  const xLabels = Array.from({ length: labelCount }, (_, i) => {
    const idx = Math.round(i / (labelCount - 1) * (ts.length - 1))
    return { x: xOf(idx), label: fmtDate(ts[idx], range), anchor: i === 0 ? 'start' : i === labelCount - 1 ? 'end' : 'middle' }
  })

  const yLabels = [0, 1 / 3, 2 / 3, 1].map(t => ({
    y:     yOf(rawMin + t * (rawMax - rawMin)),
    label: fmtPrice(rawMin + t * (rawMax - rawMin)),
  }))

  // Puntero unificado (ratón y táctil): arrastrar el dedo sobre el gráfico mueve la guía.
  function moveTo(e) {
    const rect = boxRef.current?.getBoundingClientRect()
    if (!rect) return
    const relX = e.clientX - rect.left - PAD.left
    const idx = Math.min(closes.length - 1, Math.max(0, Math.round(relX / IW * (closes.length - 1))))
    setHover({
      idx, x: xOf(idx),
      yPrice: yOf(closes[idx]), yTR: trSeries ? yOf(trSeries[idx]) : null,
      price: closes[idx], trPrice: trSeries?.[idx] ?? null, ts: ts[idx],
    })
  }

  // % de variación desde el inicio
  const priceGain = ((closes[closes.length - 1] / firstClose) - 1) * 100
  const trGain    = trSeries ? ((trSeries[trSeries.length - 1] / firstClose) - 1) * 100 : null
  const pct = v => `${v >= 0 ? '+' : ''}${v.toFixed(1).replace('.', ',')}%`

  const chip = (color, label, dashed) => (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>
      <i style={{ width: 16, height: 0, borderTop: `3px ${dashed ? 'dashed' : 'solid'} ${color}`, borderRadius: 2 }} />{label}
    </span>
  )

  return (
    <div>
      {/* Resumen: variación del periodo bien visible + leyenda con chips */}
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 6, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 22, fontWeight: 800, color: priceColor, fontVariantNumeric: 'tabular-nums' }}>{pct(priceGain)}</span>
        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>en el periodo · mín {fmtPrice(rawMin)} · máx {fmtPrice(rawMax)}</span>
      </div>
      <div style={{ display: 'flex', gap: '6px 14px', marginBottom: 8, flexWrap: 'wrap' }}>
        {chip(priceColor, 'Precio')}
        {trSeries && chip(c.accent, `Con dividendos${trGain != null ? ` ${pct(trGain)}` : ''}`, true)}
        {benchSeries && chip(c.warning, `${benchName || 'Benchmark'}${benchGain != null ? ` ${pct(benchGain)}` : ''}`, true)}
        {showAvgCost && chip(c.purple, `Tu precio medio ${fmtPrice(avgCost)}`, true)}
      </div>

      <div ref={boxRef} style={{ position: 'relative', touchAction: 'pan-y', userSelect: 'none' }}
        onPointerDown={moveTo} onPointerMove={moveTo}
        onPointerLeave={e => { if (e.pointerType === 'mouse') setHover(null) }}
        onPointerCancel={() => setHover(null)}>
        {/* Tooltip */}
        {hover && (
          <div style={{
            position: 'absolute', top: 2, zIndex: 10, pointerEvents: 'none', whiteSpace: 'nowrap',
            left: hover.x, transform: hover.x > w * 0.6 ? 'translateX(calc(-100% - 10px))' : 'translateX(10px)',
            background: 'var(--bg-elev)', border: '1px solid var(--border-strong)', borderRadius: 10, padding: '7px 11px',
            boxShadow: '0 8px 24px rgba(0,0,0,0.28)',
          }}>
            <p style={{ fontSize: 11.5, color: 'var(--text-muted)', margin: '0 0 2px' }}>{fmtDate(hover.ts, range)}</p>
            <p style={{ fontSize: 15, fontWeight: 800, color: priceColor, margin: 0, fontVariantNumeric: 'tabular-nums' }}>{fmtPrice(hover.price)}</p>
            {hover.trPrice != null && (
              <p style={{ fontSize: 12, color: c.accent, margin: '2px 0 0', fontVariantNumeric: 'tabular-nums' }}>Con dividendos {fmtPrice(hover.trPrice)}</p>
            )}
          </div>
        )}

        <svg width={w} height={Hc} viewBox={`0 0 ${w} ${Hc}`} style={{ display: 'block', width: '100%', height: Hc }} role="img" aria-label="Gráfico de precio">
          <defs>
            <linearGradient id="grad-price" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%"   stopColor={priceColor} stopOpacity="0.22" />
              <stop offset="100%" stopColor={priceColor} stopOpacity="0" />
            </linearGradient>
            <linearGradient id="grad-tr" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%"   stopColor={c.accent} stopOpacity="0.16" />
              <stop offset="100%" stopColor={c.accent} stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Rejilla + etiquetas del eje Y */}
          {yLabels.map((l, i) => (
            <g key={i}>
              <line x1={PAD.left} x2={w - PAD.right} y1={l.y} y2={l.y} stroke={c.grid} strokeWidth="1" strokeDasharray="2 5" />
              <text x={PAD.left - 8} y={l.y + 4} textAnchor="end" fontSize={fs} fill={c.textMuted} fontFamily="inherit">{l.label}</text>
            </g>
          ))}

          {trSeries && trArea && <path d={trArea} fill="url(#grad-tr)" />}
          {trSeries && trLine && <path d={trLine} stroke={c.accent} strokeWidth="2" fill="none" strokeLinejoin="round" strokeLinecap="round" strokeDasharray="5 3" />}

          {benchLine && <path d={benchLine} stroke={c.warning} strokeWidth="2" fill="none" strokeLinejoin="round" strokeDasharray="6 4" opacity="0.9" />}

          <path d={priceArea} fill="url(#grad-price)" />
          <path d={priceLine} stroke={priceColor} strokeWidth="2.25" fill="none" strokeLinejoin="round" strokeLinecap="round" />

          {/* Último precio: punto en el extremo derecho */}
          {!hover && <circle cx={xOf(closes.length - 1)} cy={yOf(closes[closes.length - 1])} r="4" fill={priceColor} stroke={c.bgElev} strokeWidth="2" />}

          {avgCostY != null && (
            <line x1={PAD.left} x2={w - PAD.right} y1={avgCostY} y2={avgCostY} stroke={c.purple} strokeWidth="1.5" strokeDasharray="5 4" />
          )}

          {hover && (
            <>
              <line x1={hover.x} x2={hover.x} y1={PAD.top} y2={baseY} stroke={c.textMuted} strokeWidth="1" strokeDasharray="3 3" opacity="0.7" />
              <circle cx={hover.x} cy={hover.yPrice} r="5" fill={priceColor} stroke={c.bgElev} strokeWidth="2" />
              {hover.yTR != null && <circle cx={hover.x} cy={hover.yTR} r="5" fill={c.accent} stroke={c.bgElev} strokeWidth="2" />}
            </>
          )}

          {xLabels.map((l, i) => (
            <text key={i} x={l.x} y={Hc - 7} textAnchor={l.anchor} fontSize={fs} fill={c.textMuted} fontFamily="inherit">{l.label}</text>
          ))}
        </svg>
      </div>
      {small && <p style={{ fontSize: 11.5, color: 'var(--text-muted)', margin: '4px 0 0', textAlign: 'center' }}>Desliza el dedo sobre el gráfico para ver el precio de cada día</p>}
    </div>
  )
}

export default function PriceChart({ ticker, currency, avgCost, divHistory, benchmarkTicker, benchmarkName }) {
  const [range,    setRange]    = useState('1A')
  const [data,     setData]     = useState(null)
  const [loading,  setLoading]  = useState(false)
  const [error,    setError]    = useState(false)
  const [showTR,   setShowTR]   = useState(false)
  const loaded = useRef(false)

  const load = useCallback(async (r) => {
    setLoading(true)
    setError(false)
    // Timeout para no quedarse en "cargando" indefinido si el backfill cuelga
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 20000)
    try {
      const res  = await fetch(`/api/empresa/${encodeURIComponent(ticker)}/chart?range=${r}`, { cache: 'no-store', signal: ctrl.signal })
      const json = await res.json()
      if (json.error || !json.timestamps?.length) { setData(null); setError(true); return }
      // Reconstruir la línea de total return desde el historial de dividendos
      const adjCloses = buildTotalReturn(json.timestamps, json.closes, divHistory)
      // Benchmark superpuesto, convertido a la divisa del fondo y rebaseado
      let benchCloses = null
      if (benchmarkTicker) {
        try {
          const br = await fetch(`/api/empresa/${encodeURIComponent(benchmarkTicker)}/chart?range=${r}`, { cache: 'no-store' })
          const bj = await br.json()
          if (bj.timestamps?.length) {
            let bTs = bj.timestamps, bCl = bj.closes
            // Convertir el benchmark a la divisa del fondo con el FX histórico de cada día
            const benchCcy = BENCH_CCY[benchmarkTicker]
            if (benchCcy && currency && benchCcy !== currency) {
              try {
                const fxr = await fetch(`/api/empresa/${encodeURIComponent(benchCcy + currency + '=X')}/chart?range=${r}`, { cache: 'no-store' })
                const fxj = await fxr.json()
                if (fxj.timestamps?.length) bCl = convertToCurrency(bTs, bCl, fxj.timestamps, fxj.closes)
              } catch {}
            }
            benchCloses = alignBenchmark(json.timestamps, json.closes, bTs, bCl)
          }
        } catch {}
      }
      setData({ ...json, adjCloses, benchCloses, benchName: benchmarkName })
    } catch {
      setError(true)
    } finally {
      clearTimeout(timer)
      setLoading(false)
    }
  }, [ticker, divHistory, benchmarkTicker, benchmarkName, currency])

  if (!loaded.current) { loaded.current = true; load('1A') }

  function handleRange(r) { setRange(r); load(r) }

  const hasTR = data?.adjCloses?.length > 0

  return (
    <div>
      {/* Controles: periodo (segmentado, objetivo táctil ≥ 36 px) + retorno con dividendos */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
        <div role="tablist" aria-label="Periodo" style={{ display: 'flex', flex: '1 1 260px', background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 12, padding: 3, gap: 2 }}>
          {RANGES.map(r => {
            const active = r.id === range
            return (
              <button key={r.id} role="tab" aria-selected={active} onClick={() => handleRange(r.id)} style={{
                flex: 1, minHeight: 36, fontSize: 13, fontWeight: active ? 800 : 600, borderRadius: 9, border: 0,
                background: active ? 'var(--accent-bg)' : 'transparent',
                color: active ? 'var(--accent)' : 'var(--text-muted)', cursor: 'pointer', fontFamily: 'inherit',
                boxShadow: active ? 'inset 0 0 0 1px var(--accent)' : 'none',
              }}>{r.label}</button>
            )
          })}
        </div>

        <button
          onClick={() => setShowTR(v => !v)}
          disabled={!hasTR}
          aria-pressed={showTR}
          style={{
            minHeight: 42, fontSize: 13, fontWeight: showTR ? 800 : 600, padding: '0 14px', borderRadius: 12,
            border: '1px solid ' + (showTR ? 'var(--accent)' : 'var(--border)'),
            background: showTR ? 'var(--accent-bg)' : 'transparent',
            color: showTR ? 'var(--accent)' : hasTR ? 'var(--text-muted)' : 'var(--text-faint)',
            cursor: hasTR ? 'pointer' : 'default', fontFamily: 'inherit', opacity: hasTR ? 1 : 0.45,
          }}
          title="Muestra el retorno total incluyendo dividendos reinvertidos"
        >
          + Dividendos
        </button>

        {loading && <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>cargando…</span>}
      </div>

      {/* Chart */}
      {loading ? (
        <div style={{ height: H, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <p style={{ color: 'var(--text-faintest)', fontSize: 12 }}>Cargando…</p>
        </div>
      ) : (error || !data?.closes?.length) ? (
        <div style={{ height: H, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <p style={{ color: 'var(--text-faintest)', fontSize: 12 }}>Historial de precios pendiente de carga</p>
        </div>
      ) : (
        <Chart data={data} range={range} showTR={showTR} avgCost={avgCost} />
      )}
    </div>
  )
}
