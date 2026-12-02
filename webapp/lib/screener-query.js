// Consulta del screener (filtros + ordenación) — FUENTE ÚNICA compartida por la web
// (components/ScreenerClient.js) y la API de la app nativa (/api/mobile/v1/screener).
// Puro (sin React, sin red) y testeado. La app dibuja el panel de filtros desde FILTER_GROUPS
// (esquema que envía el servidor), así que web y app no pueden desincronizarse.
import { project10y, paybackYear, getWHT, rentaScore, netYieldOf, goldenRules } from '@/lib/screener'

const opt = (v, l) => ({ v, l })

// ── Esquema de filtros (grupos → filtros) ───────────────────────────────────────────────
// type: 'chips' (una opción) | 'toggle' (sí/no) | 'select' (opciones dinámicas: sectores)
export const FILTER_GROUPS = [
  { id: 'basicos', title: 'Básicos', filters: [
    { key: 'score', label: 'Score DGI', type: 'chips', options: [opt(0, 'Todas'), opt(5, '≥5'), opt(6, '≥6'), opt(7, '≥7'), opt(8, '≥8')] },
    { key: 'zona', label: 'Zona', type: 'chips', options: [opt('all', 'Todas'), opt('América', 'América'), opt('Europa', 'Europa'), opt('Asia', 'Asia'), opt('Oceanía', 'Oceanía'), opt('África', 'África')] },
    { key: 'cur', label: 'Divisa', type: 'chips', options: [opt('all', 'Todas'), opt('EUR', '€ EUR'), opt('USD', '$ USD'), opt('GBP', '£ GBP'), opt('CHF', 'CHF'), opt('CAD', 'CAD'), opt('JPY', 'JPY')] },
    { key: 'sector', label: 'Sector', type: 'select', options: [opt('all', 'Todos los sectores')] },
  ] },
  { id: 'dividendo', title: 'Dividendo', filters: [
    { key: 'yield', label: 'Yield', type: 'chips', options: [opt(0, 'Todas'), opt(1, '>1%'), opt(2, '>2%'), opt(3, '>3%'), opt(4, '>4%'), opt(5, '>5%')] },
    { key: 'streak', label: 'Racha', type: 'chips', options: [opt(0, 'Todas'), opt(5, '>5a'), opt(10, '>10a'), opt(25, '>25a'), opt(35, '>35a')] },
    { key: 'cagr', label: 'CAGR dividendo', type: 'chips', options: [opt(0, 'Todas'), opt(3, '>3%'), opt(5, '>5%'), opt(7, '>7%'), opt(10, '>10%'), opt(12, '>12%')] },
    { key: 'payout', label: 'Payout FCF', type: 'chips', options: [opt(999, 'Todas'), opt(50, '<50%'), opt(70, '<70%'), opt(90, '<90%')] },
    { key: 'safety', label: 'Seguridad del dividendo', type: 'chips', options: [opt(0, 'Todas'), opt(50, '≥50'), opt(70, '≥70 (seguro)'), opt(85, '≥85 (muy seguro)')] },
    { key: 'rule1010', label: 'Regla 10/10 (yield + CAGR ≥ 10%)', type: 'toggle' },
  ] },
  { id: 'calidad', title: 'Calidad', filters: [
    { key: 'roic', label: 'ROIC', type: 'chips', options: [opt(0, 'Todas'), opt(10, '>10%'), opt(15, '>15%'), opt(20, '>20%')] },
    { key: 'opm', label: 'Margen operativo', type: 'chips', options: [opt(0, 'Todas'), opt(10, '>10%'), opt(20, '>20%'), opt(30, '>30%')] },
    { key: 'rev', label: 'Ingresos', type: 'chips', options: [opt('all', 'Todas'), opt('pos', 'Positivo'), opt('5', '>5%'), opt('10', '>10%')] },
    { key: 'moat', label: 'Foso', type: 'chips', options: [opt('all', 'Todas'), opt('wide', 'Ancho'), opt('narrow', 'Estrecho'), opt('none', 'Sin foso')] },
    { key: 'golden', label: '5 reglas de oro', type: 'toggle' },
  ] },
  { id: 'solidez', title: 'Solidez', filters: [
    { key: 'debt', label: 'Deuda / EBITDA', type: 'chips', options: [opt(99, 'Todas'), opt(1, '<1x'), opt(2, '<2x'), opt(3, '<3x')] },
    { key: 'icov', label: 'Cobertura de intereses', type: 'chips', options: [opt(0, 'Todas'), opt(3, '>3x'), opt(5, '>5x'), opt(8, '>8x')] },
  ] },
  { id: 'tendencia', title: 'Tendencia', filters: [
    { key: 'improving', label: 'Empresas mejorando', type: 'toggle' },
    { key: 'improvingType', label: 'Tipo de mejora', type: 'chips', dependsOn: 'improving', options: [opt('any', 'Cualquiera'), opt('roic', 'ROIC'), opt('margin', 'Márgenes'), opt('debt', 'Deuda'), opt('fcf', 'FCF')] },
  ] },
  { id: 'valoracion', title: 'Valoración y tamaño', filters: [
    { key: 'mos', label: 'Margen de seguridad', type: 'chips', options: [opt(-999, 'Todas'), opt(0, 'Positivo'), opt(10, '>10%'), opt(20, '>20%')] },
    { key: 'pe', label: 'PER', type: 'chips', options: [opt(999, 'Todas'), opt(15, '<15x'), opt(20, '<20x'), opt(25, '<25x')] },
    { key: 'ev', label: 'EV / EBITDA', type: 'chips', options: [opt(999, 'Todas'), opt(8, '<8x'), opt(12, '<12x'), opt(15, '<15x')] },
    { key: 'cap', label: 'Capitalización', type: 'chips', options: [opt('all', 'Todas'), opt('small', 'Small <2 mil M'), opt('mid', 'Mid 2–10 mil M'), opt('large', 'Large 10–100 mil M'), opt('blue', 'Blue >100 mil M')] },
  ] },
]

export const INIT_FILTERS = {
  score: 0, zona: 'all', sector: 'all', cur: 'all',
  yield: 0, streak: 0, cagr: 0, rule1010: false, payout: 999, safety: 0,
  roic: 0, opm: 0, rev: 'all', moat: 'all',
  debt: 99, icov: 0,
  mos: -999, pe: 999, ev: 999, cap: 'all',
  improving: false, improvingType: 'any', golden: false,
}

// Dos modos de ranking: "Calidad DGI" (Score) y "Renta DGI" (yield neto + recuperación).
export const MODES = [
  { m: 'calidad', l: 'Calidad DGI', d: 'Ordena por la calidad del negocio y del dividendo (Score DGI): para construir una cartera de empresas excelentes.' },
  { m: 'renta', l: 'Renta DGI', d: 'Prioriza el yield neto (tras retenciones) y la rapidez de recuperación: para maximizar la renta que cobras.' },
]
export const SORTS = {
  calidad: [{ k: 'score', l: 'Nota' }, { k: 'profit', l: 'Rentables' }, { k: 'cheap', l: 'Baratas' }, { k: 'dividend', l: 'Dividendo' }],
  renta: [{ k: 'renta', l: 'Renta' }, { k: 'netyield', l: 'Yield neto' }, { k: 'payback', l: 'Recuperación' }],
}
export const MODE_DEFAULT = { calidad: 'score', renta: 'renta' }
export const ALL_SORT_KEYS = [...SORTS.calidad, ...SORTS.renta].map(s => s.k)

// Valida y completa un objeto de filtros recibido de fuera (la app lo manda como JSON): solo claves
// conocidas y con el mismo tipo que el valor por defecto → nada raro llega a las comparaciones.
export function sanitizeFilters(raw) {
  const out = { ...INIT_FILTERS }
  if (!raw || typeof raw !== 'object') return out
  for (const k of Object.keys(INIT_FILTERS)) {
    if (!(k in raw)) continue
    const def = INIT_FILTERS[k], v = raw[k]
    if (typeof def === 'boolean') out[k] = v === true
    else if (typeof def === 'number') { const n = Number(v); if (isFinite(n)) out[k] = n }
    else if (typeof v === 'string' && v.length < 40) out[k] = v
  }
  return out
}

// Proyección €1k para una empresa (idéntica a la del screener original).
export function projectCompany(co, destWHT, overrides = null) {
  if (co.y == null || co.y <= 0) return null
  const o = getWHT(co.c, overrides)
  const rows = project10y(1000, co.y, co.cagr || 0, o, destWHT, co.c === 'ES')
  if (!rows) return null
  return { y1: rows[0].net, cum10: rows[9].cum, payback: paybackYear(1000, co.y, co.cagr || 0, o, destWHT, co.c === 'ES') }
}

// ── Filtros ──────────────────────────────────────────────────────────────────────────────
export function applyFilters(companies, filters, search = '') {
  const f = filters
  const q = (search || '').trim().toLowerCase()
  const divFilterActive = f.yield > 0 || f.streak > 0 || f.cagr > 0 || f.rule1010 || f.payout < 999 || f.safety > 0
  return companies.filter(co => {
    if (q && !co.n.toLowerCase().includes(q) && !co.t.toLowerCase().includes(q)) return false
    if (f.score > 0 && (co.sc == null || co.sc < f.score)) return false
    if (f.golden && !goldenRules(co).pass) return false
    if (f.zona !== 'all' && co.cont !== f.zona) return false
    if (f.cur !== 'all' && co.cur !== f.cur) return false
    if (f.sector !== 'all' && co.s !== f.sector) return false
    // Con cualquier filtro de dividendo activo se excluyen las que no reparten dividendo.
    if (divFilterActive && co.pays === false) return false
    if (f.yield > 0 && (co.y == null || co.y < f.yield)) return false
    if (f.streak > 0 && (co.streak == null || co.streak < f.streak)) return false
    if (f.cagr > 0 && (co.cagr == null || co.cagr < f.cagr)) return false
    if (f.rule1010 && !co.r1010) return false
    if (f.payout < 999 && (co.payout == null || co.payout >= f.payout)) return false
    if (f.safety > 0 && (co.safety == null || co.safety < f.safety)) return false
    if (f.roic > 0 && (co.roic == null || co.roic < f.roic)) return false
    if (f.opm > 0 && (co.opm == null || co.opm < f.opm)) return false
    if (f.rev === 'pos' && (co.rev == null || co.rev <= 0)) return false
    if (f.rev === '5' && (co.rev == null || co.rev < 5)) return false
    if (f.rev === '10' && (co.rev == null || co.rev < 10)) return false
    if (f.moat !== 'all' && co.moat !== f.moat) return false
    if (f.debt < 99 && (co.debt == null || co.debt >= f.debt)) return false
    if (f.icov > 0 && (co.icov == null || co.icov < f.icov)) return false
    if (f.mos > -999 && (co.mos == null || co.mos < f.mos)) return false
    if (f.pe < 999 && (co.pe == null || co.pe <= 0 || co.pe >= f.pe)) return false
    if (f.ev < 999 && (co.ev == null || co.ev >= f.ev)) return false
    if (f.cap !== 'all') {
      const m = co.mcap
      if (m == null) return false
      if (f.cap === 'small' && !(m < 2000)) return false
      if (f.cap === 'mid' && !(m >= 2000 && m < 10000)) return false
      if (f.cap === 'large' && !(m >= 10000 && m < 100000)) return false
      if (f.cap === 'blue' && !(m >= 100000)) return false
    }
    if (f.improving) {
      const sel = f.improvingType
      if (sel === 'roic') { if (!(co.bRoic > 0)) return false }
      else if (sel === 'margin') { if (!(co.bMargin > 0)) return false }
      else if (sel === 'debt') { if (!(co.bDebt > 0)) return false }
      else if (sel === 'fcf') { if (!(co.bFcf > 0)) return false }
      else if (!(co.bonus > 0)) return false
    }
    return true
  })
}

// Etiquetas de los filtros activos (para los chips "✕" bajo la barra).
export function activeFilterLabels(filters) {
  const f = filters, out = []
  const add = (k, label) => out.push({ k, label })
  if (f.score > 0) add('score', `Score ≥${f.score}`)
  if (f.golden) add('golden', '5 reglas de oro')
  if (f.zona !== 'all') add('zona', f.zona)
  if (f.cur !== 'all') add('cur', `Divisa ${f.cur}`)
  if (f.sector !== 'all') add('sector', f.sector)
  if (f.yield > 0) add('yield', `Yield >${f.yield}%`)
  if (f.streak > 0) add('streak', `Racha >${f.streak}a`)
  if (f.cagr > 0) add('cagr', `CAGR >${f.cagr}%`)
  if (f.rule1010) add('rule1010', 'Regla 10/10')
  if (f.payout < 999) add('payout', `Payout <${f.payout}%`)
  if (f.safety > 0) add('safety', `Seguridad ≥${f.safety}`)
  if (f.roic > 0) add('roic', `ROIC >${f.roic}%`)
  if (f.opm > 0) add('opm', `Margen op. >${f.opm}%`)
  if (f.rev !== 'all') add('rev', `Ingresos ${f.rev === 'pos' ? '+' : '>' + f.rev + '%'}`)
  if (f.moat !== 'all') add('moat', `Foso ${f.moat}`)
  if (f.debt < 99) add('debt', `Deuda <${f.debt}x`)
  if (f.icov > 0) add('icov', `Cobertura >${f.icov}x`)
  if (f.mos > -999) add('mos', f.mos === 0 ? 'MoS positivo' : `MoS >${f.mos}%`)
  if (f.pe < 999) add('pe', `PER <${f.pe}x`)
  if (f.ev < 999) add('ev', `EV/EBITDA <${f.ev}x`)
  if (f.cap !== 'all') add('cap', `Cap. ${f.cap}`)
  if (f.improving) add('improving', 'Mejorando')
  return out
}

// ── Ordenación ───────────────────────────────────────────────────────────────────────────
export function sortCompanies(companies, sortKey, destWHT = 19, whtOverrides = null) {
  const arr = [...companies]
  const desc = val => arr.sort((a, b) => val(b) - val(a))
  if (sortKey === 'profit') {
    desc(co => { const p = projectCompany(co, destWHT, whtOverrides); return p ? p.cum10 : -Infinity })
  } else if (sortKey === 'cheap') {
    // Las valoraciones no fiables (cap de cordura, MoS>80%) se hunden al fondo.
    desc(co => co.mosUnreliable ? -Infinity : (co.mos ?? -Infinity))
  } else if (sortKey === 'dividend') {
    desc(co => co.dq ?? -Infinity)
  } else if (sortKey === 'renta') {
    desc(co => rentaScore(co, destWHT, whtOverrides) ?? -Infinity)
  } else if (sortKey === 'netyield') {
    desc(co => netYieldOf(co, destWHT, whtOverrides) ?? -Infinity)
  } else if (sortKey === 'payback') {
    arr.sort((a, b) => {
      const va = (() => { const p = projectCompany(a, destWHT, whtOverrides); return p && p.payback ? p.payback : Infinity })()
      const vb = (() => { const p = projectCompany(b, destWHT, whtOverrides); return p && p.payback ? p.payback : Infinity })()
      return va - vb   // menos años de recuperación primero
    })
  } else {
    desc(co => co.sc ?? -Infinity)
  }
  return arr
}
