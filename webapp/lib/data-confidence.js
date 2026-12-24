// Confianza en el dato de una empresa: cuánto se puede fiar el usuario de su nota y su valoración.
// No mide si la empresa es buena, sino si los datos con los que se ha juzgado son completos,
// recientes y coherentes. Con confianza baja la empresa no entra en zona de compra.

export const CONFIDENCE_LABELS = { alta: 'Alta', media: 'Media', baja: 'Baja' }

const num = v => (v != null && !isNaN(v)) ? Number(v) : null
const MONTH = 30.44 * 86400000

// Cierre del último periodo con cuentas cargadas (trimestre o año).
export function reportPeriod(f) {
  const cols = f.income_statement_annual?.columns
  const dates = [f.last_report_period, ...(Array.isArray(cols) ? cols : [])]
    .map(d => String(d ?? '').slice(0, 10)).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d))
  return dates.sort().at(-1) ?? null
}

// f: fila de company_fundamentals (con _highInflation si aplica). coverage: 0–1 de computeDGIScore.
export function dataConfidence(f, { coverage = null, valued = false } = {}, now = new Date()) {
  const serious = [], minor = []
  const period = reportPeriod(f)
  const months = period ? (now - new Date(`${period}T00:00:00Z`)) / MONTH : null

  if (coverage == null || coverage < 0.6) serious.push('Faltan demasiados datos para puntuarla')
  else if (coverage < 0.8) minor.push(`Datos disponibles para el ${Math.round(coverage * 100)}% de las métricas`)

  if (months == null) minor.push('Sin fecha de las últimas cuentas')
  else if (months > 20) serious.push(`Las últimas cuentas son de hace ${Math.round(months)} meses`)
  else if (months > 15) minor.push(`Las últimas cuentas son de hace ${Math.round(months)} meses`)

  const px = num(f.current_price), hi = num(f.week52_high), lo = num(f.week52_low)
  if (px != null && ((hi > 0 && px > hi * 1.5) || (lo > 0 && px < lo / 1.5))) {
    serious.push('El precio no cuadra con su rango de 52 semanas')
  }
  if (f._highInflation) serious.push('La inflación del país distorsiona las cuentas')
  if (num(f.div_cagr5) > 50) minor.push('Crecimiento del dividendo atípico')
  if (!valued) minor.push('Sin valor intrínseco fiable')

  const level = serious.length || minor.length >= 3 ? 'baja' : minor.length ? 'media' : 'alta'
  return { level, reasons: [...serious, ...minor], period }
}
