'use client'
import { useMemo } from 'react'
import { ComposedChart, LineChart, Bar, Line, Cell, XAxis, YAxis, Tooltip, CartesianGrid, ReferenceLine } from 'recharts'
import { fromHistoryRows, fromLiveStatements, buildQuarterlyModel } from '@/lib/quarterly'
import { ChartFrame, TipBox, useAxes } from '@/components/charts/kit'
import { moneyUnit, fmtTick, fmtMoney, fmtPct, xTickInterval } from '@/lib/chart-format'

const yoyColor = v => v == null ? 'var(--text-faint)' : v >= 0 ? 'var(--positive)' : 'var(--negative)'

function YoYStat({ label, value, yoy, isEps, cur }) {
  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, padding: '12px 14px', minWidth: 0 }}>
      <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</div>
      <div style={{ fontSize: 19, fontWeight: 800, color: 'var(--text-strong)', marginTop: 4, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
        {value == null ? '—' : isEps ? value.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : fmtMoney(value)}
      </div>
      <div style={{ fontSize: 12, fontWeight: 700, color: yoyColor(yoy), marginTop: 3 }}>
        {yoy == null ? 'sin comparativa' : `${fmtPct(yoy, 1, true)} interanual`}
      </div>
    </div>
  )
}

export default function QuarterlyTrends({ historyRows, incomeQuarterly, cashflowQuarterly, currency }) {
  const ax = useAxes()
  const { c, mobile } = ax
  const model = useMemo(() => {
    let qs = fromHistoryRows(historyRows)
    if (qs.length < 2) qs = fromLiveStatements(incomeQuarterly, cashflowQuarterly)
    return buildQuarterlyModel(qs)
  }, [historyRows, incomeQuarterly, cashflowQuarterly])

  if (!model.available) return null   // sin histórico trimestral suficiente → no se muestra

  const q = model.quarters
  const ttm = model.ttmSeries.filter(x => x.revenueTTM != null)
  const margins = q.filter(x => x.netMargin != null || x.opMargin != null)
  const rUnit = moneyUnit(q.flatMap(x => [x.revenue, x.netIncome]))
  const tUnit = moneyUnit(ttm.flatMap(x => [x.revenueTTM, x.fcfTTM, x.netIncomeTTM]))
  const cur = currency ? ` ${currency}` : ''
  const tip = { cursor: ax.cursor, wrapperStyle: ax.tooltipWrap, allowEscapeViewBox: { x: false, y: true } }
  const lastQ = q[q.length - 1], lastT = ttm[ttm.length - 1], lastM = margins[margins.length - 1]
  const dot = (color) => ({ r: mobile ? 3.5 : 3, fill: color, strokeWidth: 0 })

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <style>{`.qt-3m{display:grid;grid-template-columns:repeat(auto-fit,minmax(138px,1fr));gap:10px}
        .qt-2col{display:grid;grid-template-columns:1fr;gap:14px}@media(min-width:820px){.qt-2col{grid-template-columns:1fr 1fr}}`}</style>

      <div>
        <h3 style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-strong)', margin: 0 }}>Evolución trimestral e interanual</h3>
        <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: '3px 0 0' }}>
          Último trimestre ({model.latest.period}) frente al mismo trimestre del año anterior
        </p>
      </div>

      {/* 1 — Resumen YoY del último trimestre */}
      <div className="qt-3m">
        <YoYStat label="Ingresos" value={model.latest.revenue} yoy={model.latest.revenueYoY} />
        <YoYStat label="Beneficio neto" value={model.latest.netIncome} yoy={model.latest.netIncomeYoY} />
        <YoYStat label={`BPA${cur}`} value={model.latest.eps} yoy={model.latest.epsYoY} isEps />
      </div>
      {model.ttm.revenue != null && (
        <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: 0, lineHeight: 1.6 }}>
          <b style={{ color: 'var(--text)' }}>Últimos 12 meses:</b> ingresos {fmtMoney(model.ttm.revenue)}{cur}
          {model.ttm.revenueYoY != null && <b style={{ color: yoyColor(model.ttm.revenueYoY) }}> ({fmtPct(model.ttm.revenueYoY, 1, true)})</b>}
          {' · '}beneficio {fmtMoney(model.ttm.netIncome)}
          {model.ttm.netIncomeYoY != null && <b style={{ color: yoyColor(model.ttm.netIncomeYoY) }}> ({fmtPct(model.ttm.netIncomeYoY, 1, true)})</b>}
          {model.ttm.fcf != null && <> · caja libre {fmtMoney(model.ttm.fcf)}{model.ttm.fcfYoY != null && <b style={{ color: yoyColor(model.ttm.fcfYoY) }}> ({fmtPct(model.ttm.fcfYoY, 1, true)})</b>}</>}
        </p>
      )}

      {/* 2 — Ingresos y beneficio por trimestre + línea YoY */}
      <ChartFrame
        title="Ingresos y beneficio por trimestre" unit={rUnit.pill}
        subtitle={`Barras: importe${rUnit.word ? ` en ${rUnit.word}` : ''} · línea: crecimiento interanual de ingresos`}
        legend={[{ label: 'Ingresos', color: c.blue }, { label: 'Beneficio neto', color: c.positive }, { label: 'Ingresos YoY %', color: c.orange, kind: 'line' }]}
        summary={lastQ ? [
          { label: `${lastQ.label} · Ingresos`, value: fmtMoney(lastQ.revenue) },
          { label: 'Beneficio', value: fmtMoney(lastQ.netIncome) },
          ...(lastQ.revenueYoY != null ? [{ label: 'YoY', value: fmtPct(lastQ.revenueYoY, 1, true) }] : []),
        ] : null}
        height={{ mobile: 250, desktop: 280 }}
      >
        <ComposedChart data={q} margin={{ ...ax.margin, right: mobile ? 2 : 10 }} barGap={3} barCategoryGap="24%">
          <CartesianGrid {...ax.grid} />
          <XAxis dataKey="label" {...ax.x} interval={xTickInterval(q.length, mobile)} />
          <YAxis yAxisId="v" {...ax.y} tickFormatter={v => fmtTick(v, rUnit)} />
          <YAxis yAxisId="p" orientation="right" {...ax.y} width={mobile ? 34 : 40} tickFormatter={v => v + '%'} />
          <Tooltip {...tip} content={({ active, payload }) => active && payload?.length ? (() => { const d = payload[0].payload; return (
            <TipBox title={`${d.label} · ${d.period}`} rows={[
              { label: 'Ingresos', value: fmtMoney(d.revenue), color: c.blue },
              { label: 'Beneficio neto', value: fmtMoney(d.netIncome), color: c.positive },
              { label: 'Ingresos YoY', value: fmtPct(d.revenueYoY, 1, true), valueColor: yoyColor(d.revenueYoY) },
              { label: 'Beneficio YoY', value: fmtPct(d.netIncomeYoY, 1, true), valueColor: yoyColor(d.netIncomeYoY) },
            ]} />) })() : null} />
          <ReferenceLine yAxisId="p" y={0} stroke={c.grid} strokeDasharray="3 3" />
          <Bar yAxisId="v" dataKey="revenue" name="Ingresos" fill={c.blue} {...ax.bar} />
          <Bar yAxisId="v" dataKey="netIncome" name="Beneficio neto" {...ax.bar}>
            {q.map((d, i) => <Cell key={i} fill={d.netIncome < 0 ? c.negative : c.positive} />)}
          </Bar>
          <Line yAxisId="p" dataKey="revenueYoY" name="Ingresos YoY %" stroke={c.orange} strokeWidth={2.5} dot={dot(c.orange)} activeDot={{ r: 5 }} connectNulls />
        </ComposedChart>
      </ChartFrame>

      <div className="qt-2col">
        {/* 3 — Tendencia TTM */}
        {ttm.length > 0 && (
          <ChartFrame
            title="Tendencia de 12 meses (TTM)" unit={tUnit.pill}
            subtitle="Suma móvil de 4 trimestres: el momentum entre informes anuales"
            legend={[{ label: 'Ingresos', color: c.blue, kind: 'line' }, { label: 'Caja libre (FCF)', color: c.positive, kind: 'line' }]}
            summary={lastT ? [
              { label: `${lastT.label} · Ingresos`, value: fmtMoney(lastT.revenueTTM) },
              { label: 'FCF', value: fmtMoney(lastT.fcfTTM) },
            ] : null}
          >
            <LineChart data={ttm} margin={{ ...ax.margin, right: mobile ? 14 : 14 }}>
              <CartesianGrid {...ax.grid} />
              <XAxis dataKey="label" {...ax.x} interval={xTickInterval(ttm.length, mobile)} padding={{ left: 6, right: 6 }} />
              <YAxis {...ax.y} tickFormatter={v => fmtTick(v, tUnit)} />
              <Tooltip {...tip} content={({ active, payload }) => active && payload?.length ? (() => { const d = payload[0].payload; return (
                <TipBox title={d.label} rows={[
                  { label: 'Ingresos TTM', value: fmtMoney(d.revenueTTM), color: c.blue },
                  { label: 'FCF TTM', value: fmtMoney(d.fcfTTM), color: c.positive },
                  { label: 'Beneficio TTM', value: fmtMoney(d.netIncomeTTM), color: c.accent },
                ]} />) })() : null} />
              <Line dataKey="revenueTTM" name="Ingresos" stroke={c.blue} strokeWidth={2.5} dot={dot(c.blue)} activeDot={{ r: 5 }} connectNulls />
              <Line dataKey="fcfTTM" name="FCF" stroke={c.positive} strokeWidth={2.5} dot={dot(c.positive)} activeDot={{ r: 5 }} connectNulls />
            </LineChart>
          </ChartFrame>
        )}

        {/* 4 — Márgenes por trimestre */}
        {margins.length > 0 && (
          <ChartFrame
            title="Márgenes por trimestre" unit="%"
            subtitle="Operativo y neto sobre ingresos"
            legend={[{ label: 'Operativo', color: c.accent, kind: 'line' }, { label: 'Neto', color: c.orange, kind: 'line' }]}
            summary={lastM ? [
              { label: `${lastM.label} · Operativo`, value: fmtPct(lastM.opMargin) },
              { label: 'Neto', value: fmtPct(lastM.netMargin) },
            ] : null}
          >
            <LineChart data={margins} margin={{ ...ax.margin, right: 14 }}>
              <CartesianGrid {...ax.grid} />
              <XAxis dataKey="label" {...ax.x} interval={xTickInterval(margins.length, mobile)} padding={{ left: 6, right: 6 }} />
              <YAxis {...ax.y} tickFormatter={v => v + '%'} />
              <Tooltip {...tip} content={({ active, payload }) => active && payload?.length ? (() => { const d = payload[0].payload; return (
                <TipBox title={d.label} rows={[
                  { label: 'Margen operativo', value: fmtPct(d.opMargin), color: c.accent },
                  { label: 'Margen neto', value: fmtPct(d.netMargin), color: c.orange },
                ]} />) })() : null} />
              <Line dataKey="opMargin" name="Operativo" stroke={c.accent} strokeWidth={2.5} dot={dot(c.accent)} activeDot={{ r: 5 }} connectNulls />
              <Line dataKey="netMargin" name="Neto" stroke={c.orange} strokeWidth={2.5} dot={dot(c.orange)} activeDot={{ r: 5 }} connectNulls />
            </LineChart>
          </ChartFrame>
        )}
      </div>
    </div>
  )
}
