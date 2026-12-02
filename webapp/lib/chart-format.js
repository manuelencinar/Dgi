// Formato numérico de gráficos (puro, testeado). Pensado para ejes pequeños de móvil:
// los ticks llevan solo el número (sin sufijo) y la unidad va en una etiqueta del gráfico.
const NF = (d) => new Intl.NumberFormat('es-ES', { maximumFractionDigits: d, minimumFractionDigits: 0 })

// Unidad común para una serie de importes en unidades (dólares, euros…).
// → { div, pill, word }  p. ej. 4,7e10 → { div: 1e9, pill: 'mil M', word: 'miles de millones' }
export function moneyUnit(values) {
  const max = Math.max(0, ...(values || []).filter(v => v != null && isFinite(v)).map(Math.abs))
  if (max >= 1e12) return { div: 1e12, pill: 'billones', word: 'billones' }
  if (max >= 1e9)  return { div: 1e9,  pill: 'mil M',    word: 'miles de millones' }
  if (max >= 1e6)  return { div: 1e6,  pill: 'M',        word: 'millones' }
  if (max >= 1e3)  return { div: 1e3,  pill: 'mil',      word: 'miles' }
  return { div: 1, pill: '', word: '' }
}

// Tick de eje: número escalado, 0-1 decimales según magnitud (cabe en ~34 px).
export function fmtTick(v, unit) {
  if (v == null || !isFinite(v)) return ''
  const x = v / (unit?.div || 1)
  if (x === 0) return '0'
  const a = Math.abs(x)
  // Enteros sin decimales; si no, 1 decimal hasta 100 (10,5 no puede salir como "11").
  if (Number.isInteger(x) || a >= 100) return NF(0).format(x)
  return NF(1).format(x)
}

// Importe legible y no ambiguo (valor en unidades): 4,7e10 → "47,1 mil M", 1,3e8 → "130 M".
export function fmtMoney(v, cur = '') {
  if (v == null || !isFinite(v)) return '—'
  const a = Math.abs(v)
  let out
  if (a >= 1e12)      out = NF(2).format(v / 1e12) + ' billones'
  else if (a >= 1e9)  out = NF(a >= 1e11 ? 0 : 1).format(v / 1e9) + ' mil M'
  else if (a >= 1e6)  out = NF(a >= 1e8 ? 0 : 1).format(v / 1e6) + ' M'
  else if (a >= 1e3)  out = NF(1).format(v / 1e3) + ' mil'
  else                out = NF(2).format(v)
  return cur ? `${out} ${cur}` : out
}

export function fmtPct(v, d = 1, sign = false) {
  if (v == null || !isFinite(v)) return '—'
  return (sign && v > 0 ? '+' : '') + NF(d).format(v) + '%'
}

// Cuántas etiquetas del eje X caben: en móvil se muestra una de cada n.
export function xTickInterval(count, mobile) {
  if (!mobile) return count > 12 ? Math.ceil(count / 10) - 1 : 0
  if (count <= 6) return 0
  return Math.ceil(count / 5) - 1
}
