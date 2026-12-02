// Tokens de diseño de la app (mismos que la web, modo oscuro). Un solo sitio para colores,
// espaciado, radios y tipografía: ninguna pantalla debe usar hex ni números sueltos.
export const colors = {
  bg: '#080b14',
  bgElev: '#0d1220',
  surface: 'rgba(255,255,255,0.035)',
  surface2: 'rgba(255,255,255,0.06)',
  border: 'rgba(255,255,255,0.08)',
  borderStrong: 'rgba(255,255,255,0.14)',
  text: '#c8d0e0',
  textStrong: '#e8eef6',
  muted: '#93a0b8',
  faint: '#6f7c96',
  accent: '#818cf8',
  accentBg: 'rgba(129,140,248,0.16)',
  positive: '#34d399',
  positiveBg: 'rgba(52,211,153,0.14)',
  negative: '#f87171',
  negativeBg: 'rgba(248,113,113,0.14)',
  warning: '#fbbf24',
  warningBg: 'rgba(251,191,36,0.14)',
  blue: '#60a5fa',
  purple: '#a78bfa',
  orange: '#fb923c',
} as const

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const
export const radius = { sm: 8, md: 12, lg: 16, xl: 22, pill: 999 } as const

export const font = {
  regular: 'Figtree_400Regular',
  medium: 'Figtree_500Medium',
  semibold: 'Figtree_600SemiBold',
  bold: 'Figtree_700Bold',
  black: 'Figtree_800ExtraBold',
} as const

// Color por nota del Score DGI (0–10), igual que la web.
export function scoreColor(score: number | null | undefined): string {
  if (score == null) return colors.faint
  if (score >= 7) return colors.positive
  if (score >= 5) return colors.warning
  return colors.negative
}

export const TIER_COLORS = { rey: '#fbbf24', aristocrata: '#a78bfa', aspirante: '#60a5fa' } as const
