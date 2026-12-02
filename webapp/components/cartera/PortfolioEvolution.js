'use client'
import { useState, useEffect, useMemo } from 'react'
import { ComposedChart, Bar, Line, Area, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine, ResponsiveContainer } from 'recharts'
import { useAxes } from '@/components/charts/kit'

const CARD = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: 20 }
const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']
const BLUE = '#60a5fa', GREEN = 'var(--positive)', ORANGE = 'var(--warning)', RED = 'var(--negative)', TEAL = '#22d3ee'

const fmtEUR = (v, d = 0) => v == null || isNaN(v) ? '—' : Number(v).toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d }) + ' €'
const fmtPct = v => v == null || isNaN(v) ? '—' : (v >= 0 ? '+' : '') + Number(v).toFixed(1) + '%'
const axisEUR = v => Math.abs(v) >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : Math.abs(v) >= 1e3 ? Math.round(v / 1e3) + 'K' : String(v)

export default function PortfolioEvolution({ isPremium, summary }) {
  const nowYear = new Date().getFullYear()
  const [year, setYear] = useState(nowYear)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [mode, setMode] = useState('eur')     // 'eur' | 'pct'
  const [showDivs, setShowDivs] = useState(true)
  const [height, setHeight] = useState(280)
  const ax = useAxes({ yWidth: 40 })
  // Colores del tema resueltos (el SVG no resuelve var() en atributos → sin barras/leyendas negras).
  const { c } = ax
  const BLUE = c.blue, GREEN = c.positive, ORANGE = c.warning, RED = c.negative, TEAL = c.teal

  useEffect(() => {
    if (typeof window === 'undefined') return
    const mq = window.matchMedia('(max-width: 640px)')
    const apply = () => setHeight(mq.matches ? 250 : 290)
    apply(); mq.addEventListener?.('change', apply)
    return () => mq.removeEventListener?.('change', apply)
  }, [])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    fetch(`/api/cartera/evolucion?year=${year}`)
      .then(r => r.json())
      .then(d => { if (!cancelled) { setData(d); if (d?.flags?.hasDividends === false) setShowDivs(false); else setShowDivs(true) } })
      .catch(() => { if (!cancelled) setData(null) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [year])

  const chartData = useMemo(() => {
    if (!data?.months) return []
    const rows = data.months.map(mo => {
      const mv = mo.marketValue
      const inv = mo.investedCapital
      const has = mv != null && inv != null && !mo.noData
      const retPct = has && inv > 0 ? (mv - inv) / inv * 100 : 0
      const divPct = has && inv > 0 ? (mo.dividendsAccum || 0) / inv * 100 : 0
      return {
        name: MONTHS[mo.m - 1],
        mv: has ? mv : 0, inv: has ? inv : null,
        bandBase: has ? Math.min(mv, inv) : null,
        gain: has ? Math.max(mv - inv, 0) : 0,
        loss: has ? Math.max(inv - mv, 0) : 0,
        retPct, divAccum: mo.dividendsAccum || 0, divMonth: mo.dividendsMonth || 0, divPct,
        realized: mo.realized || 0, realizedPct: has && inv > 0 ? (mo.realized || 0) / inv * 100 : 0,
        positive: has ? mv >= inv : true, noData: !has,
      }
    })
    // Año en curso: el último punto con datos usa el VALOR EN VIVO (coherente con el
    // resumen y las KPIs), no el cierre de mes del API.
    if (year === nowYear && summary?.totalValueEUR != null) {
      for (let i = rows.length - 1; i >= 0; i--) {
        if (rows[i].noData) continue
        const mv = Math.round(summary.totalValueEUR), inv = rows[i].inv
        rows[i] = {
          ...rows[i], mv,
          bandBase: inv != null ? Math.min(mv, inv) : null,
          gain: inv != null ? Math.max(mv - inv, 0) : 0,
          loss: inv != null ? Math.max(inv - mv, 0) : 0,
          retPct: inv > 0 ? (mv - inv) / inv * 100 : 0,
          positive: inv != null ? mv >= inv : true,
        }
        break
      }
    }
    return rows
  }, [data, year, nowYear, summary])

  const hasDivs = data?.flags?.hasDividends
  const hasRealized = data?.flags?.hasRealized
  const years = data?.years || [nowYear]
  const k = data?.kpis
  // Reconciliación: para el año EN CURSO, "Valor actual / Capital invertido /
  // Ganancia latente" deben coincidir con el resumen de la cabecera (precio en
  // vivo), no con el cálculo de fin de mes del API (que provocaba cifras y signo
  // distintos justo encima). En años pasados se respeta el dato histórico del API.
  const useLive = year === nowYear && summary != null && summary.totalValueEUR != null
  const kCurrentValue = useLive ? summary.totalValueEUR : k?.currentValue
  const kInvested     = useLive && summary.totalCostEUR != null ? summary.totalCostEUR : k?.investedTotal
  const kLatent       = useLive ? summary.gainEUR : k?.latentGain
  const kLatentPct    = useLive ? summary.gainPct : k?.latentPct
  // Rentabilidad TOTAL = ganancia latente (precio) + plusvalías realizadas + dividendos
  // cobrados. Recalculada con el latente en vivo para que cuadre con las KPIs.
  const kDividends    = k?.dividendsAllTime ?? 0
  const kRealized     = k?.realizedAllTime ?? 0     // histórico, mismo periodo que dividendos
  const kTotalEUR     = (kLatent ?? 0) + kRealized + kDividends
  const kTotalPct     = kInvested > 0 ? kTotalEUR / kInvested * 100 : (useLive ? null : k?.totalReturnPct)

  return (
    <div style={{ ...CARD, marginBottom: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
        <p style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Evolución del patrimonio</p>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {isPremium && (
            <div style={{ display: 'flex', gap: 3 }}>
              {[['eur', '€ Valor'], ['pct', '% Rentab.']].map(([v, l]) => (
                <button key={v} onClick={() => setMode(v)} style={btn(mode === v)}>{l}</button>
              ))}
            </div>
          )}
          <select value={year} onChange={e => setYear(Number(e.target.value))} disabled={!isPremium}
            style={{ background: 'var(--surface-2)', border: '1px solid var(--border-strong)', borderRadius: 7, padding: '6px 10px', color: isPremium ? 'var(--text)' : 'var(--text-faint)', fontSize: 12, outline: 'none', cursor: isPremium ? 'pointer' : 'not-allowed' }}>
            {(isPremium ? years : [nowYear]).map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
      </div>

      {/* KPIs */}
      {k && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, marginBottom: 16 }}>
          <Kpi label="Valor actual" value={fmtEUR(kCurrentValue)} sub={k.contributedYear ? `Aportado en ${year}: ${k.contributedYear >= 0 ? '+' : ''}${fmtEUR(k.contributedYear)}` : null} subCol="var(--text-muted)" col="var(--text-strong)" />
          <Kpi label="Capital invertido" value={fmtEUR(kInvested)} sub="Coste medio ponderado" col="var(--text)" />
          <Kpi label="Ganancia latente" value={(kLatent >= 0 ? '+' : '') + fmtEUR(kLatent)} sub={`Precio · ${fmtPct(kLatentPct)}`} subCol={kLatent >= 0 ? GREEN : RED} col={kLatent >= 0 ? GREEN : RED} />
          {isPremium && kDividends > 0 && (
            <Kpi label="Dividendos cobrados" value={`+${fmtEUR(kDividends)}`} sub="Renta acumulada" col={GREEN} />
          )}
          {isPremium && hasRealized && (
            <Kpi label="Plusvalías realizadas" value={(kRealized >= 0 ? '+' : '') + fmtEUR(kRealized)} sub="Ventas (histórico)" col={kRealized >= 0 ? TEAL : RED} />
          )}
          {isPremium && (
            <Kpi label="Rentabilidad total" value={fmtPct(kTotalPct)} col={kTotalPct >= 0 ? GREEN : RED}
              badge={(k.sp500Pct != null && kTotalPct != null && kTotalPct > k.sp500Pct) ? '🏆 Superas al S&P 500' : null} sub={k.sp500Pct != null ? `S&P 500: ${fmtPct(k.sp500Pct)}` : 'Precio + dividendos + ventas'} />
          )}
        </div>
      )}

      {loading ? (
        <div style={{ height, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-faint)', fontSize: 13 }}>Calculando evolución…</div>
      ) : data?.flags?.empty || !chartData.length ? (
        <div style={{ height, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-faint)', fontSize: 14 }}>Sin operaciones en {year}</div>
      ) : (
        <>
          <ResponsiveContainer width="100%" height={height}>
            <ComposedChart data={chartData} margin={ax.margin} barCategoryGap="22%">
              <CartesianGrid {...ax.grid} />
              <XAxis dataKey="name" {...ax.x} interval={ax.mobile ? 1 : 0} />
              <YAxis {...ax.y} tickFormatter={mode === 'pct' ? (v => `${v}%`) : axisEUR} />
              <Tooltip content={<EvoTooltip year={year} mode={mode} hasDivs={hasDivs} />} cursor={ax.cursor} wrapperStyle={ax.tooltipWrap} allowEscapeViewBox={{ x: false, y: true }} />

              {mode === 'eur' ? (
                <>
                  <Bar dataKey="mv" radius={[5, 5, 0, 0]} maxBarSize={40}>
                    {chartData.map((d, i) => <Cell key={i} fill={d.noData ? c.surface3 : d.positive ? BLUE : RED} fillOpacity={0.9} />)}
                  </Bar>
                  {/* Banda gain/loss entre valor y capital (verde si valor>capital, roja si <) */}
                  <Area dataKey="bandBase" stackId="band" stroke="none" fill="none" fillOpacity={0} isAnimationActive={false} />
                  <Area dataKey="gain" stackId="band" stroke="none" fill={GREEN} fillOpacity={0.16} isAnimationActive={false} />
                  <Area dataKey="loss" stackId="band" stroke="none" fill={RED} fillOpacity={0.16} isAnimationActive={false} />
                  <Line dataKey="inv" stroke={GREEN} strokeWidth={2.5} dot={{ r: 3.5, fill: GREEN, strokeWidth: 0 }} isAnimationActive={false} connectNulls />
                  {hasDivs && showDivs && <Line dataKey="divAccum" stroke={ORANGE} strokeWidth={2.5} strokeDasharray="5 4" dot={{ r: 3, fill: ORANGE, strokeWidth: 0 }} isAnimationActive={false} />}
                  {hasRealized && <Line dataKey="realized" stroke={TEAL} strokeWidth={2.5} strokeDasharray="2 3" dot={{ r: 3, fill: TEAL, strokeWidth: 0 }} isAnimationActive={false} />}
                </>
              ) : (
                <>
                  <ReferenceLine y={0} stroke={c.textMuted} strokeWidth={1} />
                  <Bar dataKey="retPct" radius={[5, 5, 0, 0]} maxBarSize={40}>
                    {chartData.map((d, i) => <Cell key={i} fill={d.noData ? c.surface3 : d.retPct >= 0 ? GREEN : RED} fillOpacity={0.9} />)}
                  </Bar>
                  {hasDivs && showDivs && <Line dataKey="divPct" stroke={ORANGE} strokeWidth={2.5} strokeDasharray="5 4" dot={{ r: 3, fill: ORANGE, strokeWidth: 0 }} isAnimationActive={false} />}
                  {hasRealized && <Line dataKey="realizedPct" stroke={TEAL} strokeWidth={2.5} strokeDasharray="2 3" dot={{ r: 3, fill: TEAL, strokeWidth: 0 }} isAnimationActive={false} />}
                </>
              )}
            </ComposedChart>
          </ResponsiveContainer>

          {/* Leyenda (chips; el de dividendos es un interruptor) */}
          <div style={{ display: 'flex', gap: '8px 16px', flexWrap: 'wrap', marginTop: 10, fontSize: 12, color: 'var(--text)', alignItems: 'center', fontWeight: 600 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><i style={{ width: 10, height: 10, background: BLUE, borderRadius: 3 }} />Valor de mercado</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><i style={{ width: 16, height: 0, borderTop: `3px solid ${GREEN}`, borderRadius: 2 }} />Capital invertido</span>
            {hasDivs && (
              <button onClick={() => setShowDivs(s => !s)} aria-pressed={showDivs} style={{ background: 'none', border: 0, cursor: 'pointer', color: showDivs ? 'var(--text)' : 'var(--text-faint)', fontSize: 12, fontWeight: 600, fontFamily: 'inherit', padding: '4px 0', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <i style={{ width: 16, height: 0, borderTop: `3px dashed ${ORANGE}`, opacity: showDivs ? 1 : 0.4, borderRadius: 2 }} />Dividendos acumulados {showDivs ? '' : '(oculto)'}
              </button>
            )}
            {hasRealized && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><i style={{ width: 16, height: 0, borderTop: `3px dotted ${TEAL}`, borderRadius: 2 }} />Resultado realizado</span>
            )}
          </div>

          {data?.flags?.usedFallback && (
            <p style={{ fontSize: 9.5, color: 'var(--text-faintest)', marginTop: 8 }}>
              Algunos meses usan el precio de compra como estimación — los precios históricos se cargan progresivamente.
            </p>
          )}
        </>
      )}
    </div>
  )
}

const btn = active => ({
  padding: '5px 11px', borderRadius: 6, border: 'none', cursor: 'pointer', fontSize: 11,
  background: active ? 'rgba(99,102,241,0.2)' : 'var(--surface-2)',
  color: active ? 'var(--accent)' : 'var(--text-faint)', fontWeight: active ? 700 : 400,
})

function Kpi({ label, value, sub, subCol, col, badge }) {
  return (
    <div style={{ background: 'var(--surface)', borderRadius: 8, padding: '12px 14px', border: '1px solid var(--surface-3)' }}>
      <p style={{ fontSize: 10, color: 'var(--text-faint)', marginBottom: 4 }}>{label}</p>
      <p style={{ fontSize: 18, fontWeight: 800, color: col }}>{value}</p>
      {badge && <p style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--warning)', marginTop: 3 }}>{badge}</p>}
      {sub && <p style={{ fontSize: 10, color: subCol || 'var(--text-faintest)', marginTop: 3 }}>{sub}</p>}
    </div>
  )
}

function EvoTooltip({ active, payload, label, year, mode, hasDivs }) {
  if (!active || !payload?.length) return null
  const d = payload[0]?.payload
  if (!d) return null
  if (d.noData) return (
    <div style={{ background: 'var(--bg-elev)', border: '1px solid var(--border-strong)', borderRadius: 8, padding: '8px 12px', fontSize: 11 }}>
      <p style={{ color: 'var(--text)', fontWeight: 700 }}>{label} {year}</p>
      <p style={{ color: 'var(--text-faint)' }}>Sin datos para este mes</p>
    </div>
  )
  const gain = d.mv - d.inv
  const gainPct = d.inv > 0 ? gain / d.inv * 100 : 0
  const totalRet = d.inv > 0 ? (gain + d.divAccum + (d.realized || 0)) / d.inv * 100 : 0
  return (
    <div style={{ background: 'var(--bg-elev)', border: '1px solid var(--border-strong)', borderRadius: 8, padding: '10px 13px', fontSize: 11.5, minWidth: 200 }}>
      <p style={{ color: 'var(--text)', fontWeight: 700, marginBottom: 6 }}>{label} {year}</p>
      <Row label="Valor de mercado" val={fmtEUR(d.mv)} col="#60a5fa" />
      <Row label="Capital invertido" val={fmtEUR(d.inv)} col="var(--positive)" />
      <Row label="Ganancia latente" val={`${gain >= 0 ? '+' : ''}${fmtEUR(gain)} (${fmtPct(gainPct)})`} col={gain >= 0 ? 'var(--positive)' : 'var(--negative)'} />
      {hasDivs && d.divMonth > 0 && <Row label="Dividendos del mes" val={fmtEUR(d.divMonth, 2)} col="var(--warning)" />}
      {hasDivs && d.divAccum > 0 && <Row label="Dividendos acumulados" val={fmtEUR(d.divAccum, 2)} col="var(--warning)" />}
      {d.realized !== 0 && <Row label="Resultado realizado acum." val={`${d.realized >= 0 ? '+' : ''}${fmtEUR(d.realized, 2)}`} col={d.realized >= 0 ? '#22d3ee' : 'var(--negative)'} />}
      <Row label="Rentab. total (con div.)" val={fmtPct(totalRet)} col="var(--accent)" />
    </div>
  )
}
function Row({ label, val, col }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14, marginBottom: 2 }}>
      <span style={{ color: 'var(--text-muted)' }}>{label}</span>
      <span style={{ color: col || 'var(--text)', fontWeight: 600 }}>{val}</span>
    </div>
  )
}
