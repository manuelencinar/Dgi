// Formato numérico es-ES (misma convención que la web). Nunca devuelve "NaN"/"null": un dato
// que falta se pinta como guion largo. Formateador PROPIO (no Intl): garantiza el separador de miles
// también en cifras de 4 dígitos ("9.420"), que Intl es-ES omite, y es idéntico en todos los móviles.
const ok = (v: unknown): v is number => typeof v === 'number' && isFinite(v)

function es(v: number, min: number, max: number): string {
  const neg = v < 0
  let t = Math.abs(v).toFixed(max)
  if (max > min && t.includes('.')) {
    t = t.replace(/0+$/, '')
    const dec = (t.split('.')[1] ?? '').length
    if (dec < min) t = Math.abs(v).toFixed(min)
    else if (t.endsWith('.')) t = t.slice(0, -1)
  }
  const [int, dec] = t.split('.')
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${neg ? '-' : ''}${grouped}${dec ? ',' + dec : ''}`
}
const nf = (min: number, max: number) => ({ format: (v: number) => es(v, min, max) })
const NF2 = nf(2, 2), NF0 = nf(0, 0), NF1 = nf(0, 1)

export const DASH = '—'

export function fmtPrice(v: number | null | undefined, cur?: string | null): string {
  if (!ok(v)) return DASH
  const a = Math.abs(v)
  const s = a >= 10000 ? NF0.format(v) : a >= 1000 ? NF1.format(v) : NF2.format(v)
  return cur ? `${s} ${cur}` : s
}

export function fmtPct(v: number | null | undefined, digits = 1, sign = false): string {
  if (!ok(v)) return DASH
  const s = nf(digits, digits).format(v)
  return `${sign && v > 0 ? '+' : ''}${s}%`
}

export function fmtNum(v: number | null | undefined, digits = 1): string {
  return ok(v) ? nf(digits, digits).format(v) : DASH
}

// Para el eje Y del gráfico y cifras grandes.
export function fmtCompact(v: number | null | undefined): string {
  if (!ok(v)) return DASH
  const a = Math.abs(v)
  if (a >= 1e9) return `${NF1.format(v / 1e9)} mil M`
  if (a >= 1e6) return `${NF1.format(v / 1e6)} M`
  if (a >= 1e3) return `${NF1.format(v / 1e3)} mil`
  return NF2.format(v)
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return DASH
  const d = new Date(iso.length <= 10 ? `${iso}T12:00:00` : iso)
  if (isNaN(d.getTime())) return DASH
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })
}

export const isNum = ok

// Euros con separador de miles (para importes grandes en cartera).
export function fmtEUR(v: number | null | undefined, digits = 0): string {
  return ok(v) ? `${es(v, digits, digits)} €` : DASH
}
