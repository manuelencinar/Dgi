'use client'
import { useMemo } from 'react'
import {
  BarChart, ComposedChart, Bar, Line, XAxis, YAxis,
  Tooltip, Cell, CartesianGrid,
} from 'recharts'
import { ChartFrame, ChartGrid, TipBox, useAxes } from '@/components/charts/kit'
import { moneyUnit, fmtTick, fmtMoney, fmtPct as fmtPctC, xTickInterval } from '@/lib/chart-format'

// ── helpers de datos ────────────────────────────────────────────────────────

// Lee una fila de un estado {columns,data} → { año: valor }
function readRow(stmt, ...labels) {
  const d = stmt?.data, cols = stmt?.columns
  if (!d || !Array.isArray(cols)) return {}
  let arr = null
  for (const l of labels) { if (Array.isArray(d[l])) { arr = d[l]; break } }
  if (!arr) return {}
  const out = {}
  cols.forEach((c, i) => {
    const y = parseInt(String(c).slice(0, 4), 10)
    const v = arr[i]
    if (!isNaN(y) && v != null && !isNaN(v)) out[y] = Number(v)
  })
  return out
}

function sortedYears(...maps) {
  const s = new Set()
  maps.forEach(m => Object.keys(m).forEach(y => s.add(Number(y))))
  return [...s].filter(y => !isNaN(y)).sort((a, b) => a - b)
}

function pctChange(cur, prev) {
  if (cur == null || prev == null || prev === 0) return null
  return ((cur - prev) / Math.abs(prev)) * 100
}

// ── tooltips ────────────────────────────────────────────────────────────────
const money = (v, cur) => fmtMoney(v, cur)

function ResultsTooltip({ active, payload, c, cur }) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return <TipBox title={d.year} rows={[
    { label: 'Ingresos', value: money(d.revenue, cur), color: c.blue },
    { label: 'Beneficio neto', value: money(d.net_income, cur), color: d.net_income < 0 ? c.negative : c.positive },
    { label: 'Margen neto', value: d.netMargin != null ? fmtPctC(d.netMargin) : '—' },
    { label: 'Var. ingresos', value: fmtPctC(d.revChange, 1, true) },
  ]} />
}

function FcfTooltip({ active, payload, c, cur }) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return <TipBox title={d.year} rows={[
    { label: 'CFO', value: money(d.cfo, cur), color: c.blue },
    { label: 'FCF', value: money(d.fcf, cur), color: d.fcf < 0 && !d.isUtility ? c.negative : c.positive },
    { label: 'Conversión FCF', value: d.conv != null ? fmtPctC(d.conv) : '—' },
    { label: 'Var. FCF', value: fmtPctC(d.fcfChange, 1, true) },
  ]} />
}

function BalanceTooltip({ active, payload, c, cur }) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return <TipBox title={d.year} rows={[
    { label: 'Activo total', value: money(d.assets, cur), color: c.warning },
    { label: 'Pasivo total', value: money(d.liabilities, cur), color: c.negative },
    { label: 'Patrimonio neto', value: money(d.equity, cur), color: d.equity < 0 ? c.negative : c.accent },
    { label: 'Deuda / activo', value: d.debtRatio != null ? fmtPctC(d.debtRatio) : '—' },
  ]} note={d.equity < 0 ? 'Patrimonio neto negativo — habitual en empresas con recompras masivas de acciones.' : null} />
}

// ── componente principal ────────────────────────────────────────────────────

// Recorta a los últimos N ejercicios (los datos vienen ordenados ascendente por año).
function lastN(arr, n) { return (!n || n === 'max' || arr.length <= n) ? arr : arr.slice(-n) }

export default function StatementCharts({ income, cashflow, balance, type, bankNpl, maxYears = 'max', currency = '' }) {
  const ax = useAxes()
  const { c, mobile } = ax
  const isBank = Array.isArray(bankNpl)
  const nplData = isBank ? bankNpl.map(h => ({ period: h.period, npl: h.value })) : []
  const isUtility = type === 'utilities'

  const { results, fcf, bal } = useMemo(() => {
    // RESULTADOS
    const rev = readRow(income, 'Ingresos Totales', 'Total Revenue', 'Total Revenues', 'Operating Revenue')
    const ni = readRow(income, 'Beneficio Neto', 'Net Income', 'Net Income Common Stockholders')
    let years = sortedYears(rev, ni)
    const results = years.map((y, idx) => {
      const r = rev[y] ?? null, n = ni[y] ?? null
      return {
        year: y, revenue: r, net_income: n,
        netMargin: r && n != null ? (n / r) * 100 : null,
        revChange: pctChange(r, rev[years[idx - 1]]),
      }
    })

    // FCF
    const cfo = readRow(cashflow, 'Cash Flow Operativo', 'Operating Cash Flow', 'Total Cash From Operating Activities', 'Cash Flow From Continuing Operating Activities')
    const fcfR = readRow(cashflow, 'Flujo de Caja Libre', 'Free Cash Flow')
    const fy = sortedYears(cfo, fcfR)
    const fcf = fy.map((y, idx) => {
      const o = cfo[y] ?? null, f = fcfR[y] ?? null
      return {
        year: y, cfo: o, fcf: f, isUtility,
        conv: o && f != null ? (f / o) * 100 : null,
        fcfChange: pctChange(f, fcfR[fy[idx - 1]]),
      }
    })

    // BALANCE
    const eq = readRow(balance, 'Patrimonio Neto', 'Total Stockholder Equity', 'Stockholders Equity', 'Common Stock Equity')
    const liab = readRow(balance, 'Total Pasivo', 'Total Liabilities Net Minority Interest', 'Total Liabilities')
    const at = readRow(balance, 'Activos Totales', 'Total Assets')
    const by = sortedYears(eq, liab, at)
    const bal = by.map(y => {
      const e = eq[y] ?? null, l = liab[y] ?? null, a = at[y] ?? null
      return { year: y, equity: e, liabilities: l, assets: a, debtRatio: a && l != null ? (l / a) * 100 : null }
    })

    return { results, fcf, bal }
  }, [income, cashflow, balance, isUtility])

  // Recorte según el selector de rango (4 / 8 / Máx) compartido de la pestaña Finanzas.
  const rData = lastN(results, maxYears), fData = lastN(fcf, maxYears), bData = lastN(bal, maxYears)

  const rUnit = moneyUnit([...rData.map(d => d.revenue), ...rData.map(d => d.net_income)])
  const fUnit = moneyUnit([...fData.map(d => d.cfo), ...fData.map(d => d.fcf)])
  const bUnit = moneyUnit([...bData.map(d => d.assets), ...bData.map(d => d.liabilities), ...bData.map(d => d.equity)])

  // Si no hay ningún gráfico con datos, no mostramos el bloque.
  const middleEmpty = isBank ? nplData.length === 0 : fData.length === 0
  if (rData.length === 0 && bData.length === 0 && middleEmpty) return null

  const last = arr => arr[arr.length - 1]
  const xi = n => xTickInterval(n, mobile)
  const tipProps = { cursor: ax.cursor, wrapperStyle: ax.tooltipWrap, allowEscapeViewBox: { x: false, y: true } }

  return (
    <div>
      <p style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.1em', margin: '0 0 12px' }}>Evolución financiera</p>

      <ChartGrid cols={3}>
        {/* 1 — RESULTADOS */}
        {rData.length > 0 && (
          <ChartFrame
            title="Resultados" unit={rUnit.pill}
            subtitle={rUnit.word ? `Importes en ${rUnit.word}` : undefined}
            legend={[{ label: 'Ingresos', color: c.blue }, { label: 'Beneficio neto', color: c.positive }]}
            summary={last(rData) ? [
              { label: `${last(rData).year} · Ingresos`, value: fmtMoney(last(rData).revenue, currency) },
              { label: 'Beneficio', value: fmtMoney(last(rData).net_income, currency) },
              ...(last(rData).netMargin != null ? [{ label: 'Margen neto', value: fmtPctC(last(rData).netMargin) }] : []),
            ] : null}
          >
            <BarChart data={rData} margin={ax.margin} barGap={3} barCategoryGap="26%">
              <CartesianGrid {...ax.grid} />
              <XAxis dataKey="year" {...ax.x} interval={xi(rData.length)} />
              <YAxis {...ax.y} tickFormatter={v => fmtTick(v, rUnit)} />
              <Tooltip content={<ResultsTooltip c={c} cur={currency} />} {...tipProps} />
              <Bar dataKey="revenue" name="Ingresos" fill={c.blue} {...ax.bar} />
              <Bar dataKey="net_income" name="Beneficio neto" {...ax.bar}>
                {rData.map((d, i) => <Cell key={i} fill={d.net_income < 0 ? c.negative : c.positive} />)}
              </Bar>
            </BarChart>
          </ChartFrame>
        )}

        {/* 2 — En banca: evolución del NPL (morosidad, solo si hay datos). Resto: FCF. */}
        {isBank ? (nplData.length > 0 && (
          <ChartFrame
            title="Morosidad (NPL)" unit="%"
            summary={[{ label: `${last(nplData).period}`, value: fmtPctC(last(nplData).npl, 2) }]}
          >
            <ComposedChart data={nplData} margin={ax.margin}>
              <CartesianGrid {...ax.grid} />
              <XAxis dataKey="period" {...ax.x} interval={xi(nplData.length)} />
              <YAxis {...ax.y} allowDecimals tickFormatter={v => v + '%'} />
              <Tooltip {...tipProps} content={({ active, payload }) => active && payload?.length
                ? <TipBox title={payload[0].payload.period} rows={[{ label: 'NPL', value: fmtPctC(payload[0].payload.npl, 2), color: c.negative }]} /> : null} />
              <Line dataKey="npl" name="NPL %" stroke={c.negative} strokeWidth={2.5} dot={{ r: 3.5, fill: c.negative, strokeWidth: 0 }} activeDot={{ r: 5 }} />
            </ComposedChart>
          </ChartFrame>
        )) : (fData.length > 0 && (
          <ChartFrame
            title="Flujo de caja libre" unit={fUnit.pill}
            subtitle={fUnit.word ? `Importes en ${fUnit.word}` : undefined}
            legend={[{ label: 'Flujo operativo (CFO)', color: c.blue }, { label: 'Caja libre (FCF)', color: c.positive }]}
            summary={last(fData) ? [
              { label: `${last(fData).year} · CFO`, value: fmtMoney(last(fData).cfo, currency) },
              { label: 'FCF', value: fmtMoney(last(fData).fcf, currency) },
              ...(last(fData).conv != null ? [{ label: 'Conversión', value: fmtPctC(last(fData).conv, 0) }] : []),
            ] : null}
          >
            <BarChart data={fData} margin={ax.margin} barGap={3} barCategoryGap="26%">
              <CartesianGrid {...ax.grid} />
              <XAxis dataKey="year" {...ax.x} interval={xi(fData.length)} />
              <YAxis {...ax.y} tickFormatter={v => fmtTick(v, fUnit)} />
              <Tooltip content={<FcfTooltip c={c} cur={currency} />} {...tipProps} />
              <Bar dataKey="cfo" name="CFO" fill={c.blue} {...ax.bar} />
              <Bar dataKey="fcf" name="FCF" {...ax.bar}>
                {fData.map((d, i) => <Cell key={i} fill={d.fcf < 0 && !isUtility ? c.negative : c.positive} />)}
              </Bar>
            </BarChart>
          </ChartFrame>
        ))}

        {/* 3 — BALANCE */}
        {bData.length > 0 && (
          <ChartFrame
            title="Balance" unit={bUnit.pill}
            subtitle={bUnit.word ? `Importes en ${bUnit.word}` : undefined}
            legend={[{ label: 'Patrimonio neto', color: c.accent }, { label: 'Pasivo total', color: c.negative }, { label: 'Activo total', color: c.warning, kind: 'line' }]}
            summary={last(bData) ? [
              { label: `${last(bData).year} · Activo`, value: fmtMoney(last(bData).assets, currency) },
              { label: 'Patrimonio', value: fmtMoney(last(bData).equity, currency) },
              ...(last(bData).debtRatio != null ? [{ label: 'Deuda/activo', value: fmtPctC(last(bData).debtRatio, 0) }] : []),
            ] : null}
          >
            <ComposedChart data={bData} margin={ax.margin}>
              <CartesianGrid {...ax.grid} />
              <XAxis dataKey="year" {...ax.x} interval={xi(bData.length)} />
              <YAxis {...ax.y} tickFormatter={v => fmtTick(v, bUnit)} />
              <Tooltip content={<BalanceTooltip c={c} cur={currency} />} {...tipProps} />
              <Bar dataKey="equity" name="Patrimonio neto" stackId="balance" maxBarSize={ax.bar.maxBarSize}>
                {bData.map((d, i) => <Cell key={i} fill={d.equity < 0 ? c.negative : c.accent} />)}
              </Bar>
              <Bar dataKey="liabilities" name="Pasivo total" stackId="balance" fill={c.negative} fillOpacity={0.85} radius={ax.bar.radius} maxBarSize={ax.bar.maxBarSize} />
              <Line dataKey="assets" name="Activo total" stroke={c.warning} strokeWidth={2.5} dot={{ r: 3.5, fill: c.warning, strokeWidth: 0 }} activeDot={{ r: 5 }} />
            </ComposedChart>
          </ChartFrame>
        )}
      </ChartGrid>
    </div>
  )
}
