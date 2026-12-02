'use client'
import { useState, useEffect, useMemo } from 'react'
import { ComposedChart, Bar, Line, Cell, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { ChartFrame, TipBox, useAxes } from '@/components/charts/kit'
import { moneyUnit, fmtTick, fmtMoney, xTickInterval } from '@/lib/chart-format'

const CARD = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: 20 }

// Ingresos en la divisa de reporte (valores absolutos). En millones (M) / miles (K),
// como en el resto de la app (evita el "billion" americano, ambiguo en español).
function fmtRevenue(v, currency) {
  if (v == null || isNaN(v)) return '—'
  const a = Math.abs(v)
  const cur = currency ? ` ${currency}` : ''
  if (a >= 1e6) return (v / 1e6).toLocaleString('es-ES', { maximumFractionDigits: 0 }) + ' M' + cur
  if (a >= 1e3) return (v / 1e3).toLocaleString('es-ES', { maximumFractionDigits: 0 }) + ' K' + cur
  return v.toLocaleString('es-ES', { maximumFractionDigits: 0 }) + cur
}
function fmtEps(v) {
  if (v == null || isNaN(v)) return '—'
  return v.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
function fmtGrowth(v) {
  if (v == null || isNaN(v)) return '—'
  return (v > 0 ? '+' : '') + (v * 100).toFixed(1) + '%'
}
const growthCol = v => v == null ? 'var(--text-faint)' : v >= 0 ? 'var(--positive)' : 'var(--negative)'

function ChartTooltip({ active, payload, currency, c }) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return <TipBox title={`${d.year} · ${d.actual ? 'real' : 'estimación'}`} rows={[
    { label: 'Ingresos', value: fmtMoney(d.revenue, currency), color: d.actual ? c.blue : c.accent },
    { label: 'Crecimiento', value: fmtGrowth(d.revenueGrowth), valueColor: growthCol(d.revenueGrowth) },
    { label: 'BPA', value: `${fmtEps(d.eps)}${currency ? ` ${currency}` : ''}`, color: c.positive },
  ]} />
}

const RECENT_REAL = 4   // ejercicios reales recientes visibles en la tabla; los anteriores se pliegan

export default function AnalystEstimates({ ticker }) {
  const ax = useAxes()
  const { c, mobile } = ax
  const [status, setStatus] = useState('loading')   // loading | ok | none
  const [data, setData] = useState(null)
  const [showOlder, setShowOlder] = useState(false)

  useEffect(() => {
    if (!ticker) { setStatus('none'); return }
    let cancelled = false
    setStatus('loading')
    fetch(`/api/empresa/${encodeURIComponent(ticker)}/estimates`)
      .then(r => r.json())
      .then(d => {
        if (cancelled) return
        // Solo se muestra si hay estimaciones futuras (lo que aporta valor frente
        // a los estados financieros que ya están en la pestaña).
        if (d?.hasData && d?.hasEstimates && Array.isArray(d.rows) && d.rows.length) {
          setData(d); setStatus('ok')
        } else setStatus('none')
      })
      .catch(() => { if (!cancelled) setStatus('none') })
    return () => { cancelled = true }
  }, [ticker])

  const rows = data?.rows
  const currency = data?.currency

  // Serie para el gráfico: barras de ingresos + línea de BPA (real sólida / est. discontinua).
  const { chartData, unit } = useMemo(() => {
    if (!rows?.length) return { chartData: [], unit: { div: 1, pill: '', word: '' } }
    const u = moneyUnit(rows.map(r => r.revenue))
    // Índice del último año real para "puentear" la línea de BPA real→estimada.
    let lastReal = -1
    rows.forEach((r, i) => { if (r.actual) lastReal = i })
    const cd = rows.map((r, i) => ({
      year: r.year,
      actual: r.actual,
      revenue: r.revenue,
      revenueGrowth: r.revenueGrowth,
      eps: r.eps,
      revScaled: r.revenue != null ? r.revenue / u.div : null,
      // Dos líneas de BPA que se tocan en el último año real (continuidad visual):
      // la real cubre los años reales; la estimada arranca en el último real (puente).
      epsReal: r.actual ? r.eps : null,
      epsEst: (!r.actual || i === lastReal) ? r.eps : null,
    }))
    return { chartData: cd, unit: u }
  }, [rows])

  // Tabla: los últimos ejercicios reales + estimaciones siempre visibles; los años
  // anteriores (histórico ampliado del backfill) se pliegan en un desplegable.
  const { tableRows, olderCount } = useMemo(() => {
    if (!rows?.length) return { tableRows: [], olderCount: 0 }
    const real = rows.filter(r => r.actual)
    const est = rows.filter(r => !r.actual)
    const nOld = Math.max(0, real.length - RECENT_REAL)
    return { tableRows: showOlder ? rows : [...real.slice(nOld), ...est], olderCount: nOld }
  }, [rows, showOlder])

  // Sin estimaciones (típico fuera de EE. UU. o sin cobertura de FMP) → no se muestra.
  if (status === 'loading' || status === 'none') return null

  return (
    <div style={CARD}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6, flexWrap: 'wrap', gap: 8 }}>
        <p style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
          Estimaciones de analistas
        </p>
        <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--accent)', background: 'rgba(99,102,241,0.12)', padding: '2px 8px', borderRadius: 5 }}>
          Consenso de analistas
        </span>
      </div>
      <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 14, lineHeight: 1.5 }}>
        Ingresos y BPA reales por ejercicio, seguidos de la proyección de consenso de los analistas.
      </p>

      {/* Gráfico combinado: barras de ingresos + línea de BPA */}
      <div style={{ marginBottom: 14 }}>
        <ChartFrame
          title="Ingresos y BPA" unit={unit.pill}
          subtitle={`Barras: ingresos${unit.word ? ` en ${unit.word}` : ''} · línea: beneficio por acción`}
          legend={[
            { label: 'Ingresos (real)', color: c.blue },
            { label: 'Ingresos (est.)', color: c.accent },
            { label: 'BPA (real)', color: c.positive, kind: 'line' },
            { label: 'BPA (est.)', color: c.positive, kind: 'line', dashed: true },
          ]}
          height={{ mobile: 250, desktop: 280 }}
        >
          <ComposedChart data={chartData} margin={{ ...ax.margin, right: mobile ? 2 : 10 }} barCategoryGap="22%">
            <CartesianGrid {...ax.grid} />
            <XAxis dataKey="year" {...ax.x} interval={xTickInterval(chartData.length, mobile)} />
            <YAxis yAxisId="rev" {...ax.y} tickFormatter={v => fmtTick(v * unit.div, unit)} />
            <YAxis yAxisId="eps" orientation="right" {...ax.y} width={mobile ? 32 : 38} allowDecimals />
            <Tooltip content={<ChartTooltip currency={currency} c={c} />} cursor={ax.cursor} wrapperStyle={ax.tooltipWrap} allowEscapeViewBox={{ x: false, y: true }} />
            <Bar yAxisId="rev" dataKey="revScaled" name="Ingresos" radius={ax.bar.radius} maxBarSize={ax.bar.maxBarSize + 10}>
              {chartData.map((d, i) => (
                <Cell key={i} fill={d.actual ? c.blue : c.accent} fillOpacity={d.actual ? 1 : 0.5} />
              ))}
            </Bar>
            <Line yAxisId="eps" dataKey="epsReal" name="BPA" stroke={c.positive} strokeWidth={2.5} dot={{ r: 3.5, fill: c.positive, strokeWidth: 0 }} activeDot={{ r: 5 }} connectNulls={false} isAnimationActive={false} />
            <Line yAxisId="eps" dataKey="epsEst" name="BPA est." stroke={c.positive} strokeWidth={2.5} strokeDasharray="5 4" dot={{ r: 3.5, fill: c.positive, strokeWidth: 0 }} activeDot={{ r: 5 }} connectNulls isAnimationActive={false} />
          </ComposedChart>
        </ChartFrame>
      </div>

      {/* Tabla años en filas (responsive, sin scroll horizontal forzado) */}
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
        <thead>
          <tr>
            {['Año', 'Ingresos', 'Crec.', `BPA${currency ? ` (${currency})` : ''}`].map((h, i) => (
              <th key={h} style={{ padding: '7px 8px', textAlign: i === 0 ? 'left' : 'right', color: 'var(--text-faint)', fontWeight: 600, borderBottom: '1px solid var(--surface-3)', whiteSpace: 'nowrap' }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {olderCount > 0 && (
            <tr>
              <td colSpan={4} style={{ padding: '4px 8px' }}>
                <button onClick={() => setShowOlder(v => !v)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--accent)', fontSize: 11.5, fontWeight: 600, padding: '2px 0' }}>
                  {showOlder ? '▾ Ocultar años anteriores' : `▸ Ver ${olderCount} ejercicio${olderCount > 1 ? 's' : ''} anterior${olderCount > 1 ? 'es' : ''}`}
                </button>
              </td>
            </tr>
          )}
          {tableRows.map(r => (
            <tr key={r.year} style={{ background: r.actual ? 'transparent' : 'rgba(99,102,241,0.06)', borderBottom: '1px solid var(--surface-2)' }}>
              <td style={{ padding: '7px 8px', whiteSpace: 'nowrap' }}>
                <span style={{ color: r.actual ? 'var(--text)' : 'var(--accent)', fontWeight: 700 }}>{r.year}</span>
                {!r.actual && <span style={{ fontSize: 9, fontWeight: 700, color: 'var(--accent)', marginLeft: 6 }}>EST.</span>}
              </td>
              <td style={{ padding: '7px 8px', textAlign: 'right', color: 'var(--text)', fontWeight: 600, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{fmtRevenue(r.revenue, null)}</td>
              <td style={{ padding: '7px 8px', textAlign: 'right', color: growthCol(r.revenueGrowth), fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{fmtGrowth(r.revenueGrowth)}</td>
              <td style={{ padding: '7px 8px', textAlign: 'right', color: 'var(--text)', fontWeight: 600, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{fmtEps(r.eps)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <p style={{ fontSize: 10, color: 'var(--text-faintest)', marginTop: 12 }}>
        Las proyecciones de analistas son consensos orientativos, no una garantía de resultados.
      </p>
    </div>
  )
}
