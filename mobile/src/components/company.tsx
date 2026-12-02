import { useState } from 'react'
import { Image, Text, View } from 'react-native'
import Svg, { Circle } from 'react-native-svg'
import { colors, font, scoreColor, TIER_COLORS } from '@/lib/theme'
import { Pill, Txt } from './ui'

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? ''

// Logo auto-alojado (bucket público company-logos); si no existe, monograma con iniciales.
export function LogoAvatar({ ticker, name, size = 40 }: { ticker: string; name: string; size?: number }) {
  const [failed, setFailed] = useState(false)
  const initials = name.replace(/[^A-Za-zÀ-ÿ0-9 ]/g, '').split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || ticker.slice(0, 2)
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360
  if (failed || !SUPABASE_URL) {
    return (
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: `hsl(${h} 45% 28%)`, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontFamily: font.bold, fontSize: size * 0.36, color: '#fff' }}>{initials}</Text>
      </View>
    )
  }
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      <Image
        source={{ uri: `${SUPABASE_URL}/storage/v1/object/public/company-logos/${encodeURIComponent(ticker)}.png` }}
        style={{ width: size * 0.78, height: size * 0.78 }}
        resizeMode="contain"
        onError={() => setFailed(true)}
      />
    </View>
  )
}

// Anillo del Score DGI (0–10).
export function ScoreRing({ score, size = 46, stroke = 5 }: { score: number | null | undefined; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const pct = score == null ? 0 : Math.max(0, Math.min(1, score / 10))
  const col = scoreColor(score)
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.surface2} strokeWidth={stroke} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={col} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${c * pct} ${c}`} />
      </Svg>
      <Text style={{ fontFamily: font.black, fontSize: size * 0.34, color: col }}>{score == null ? '—' : score.toFixed(1).replace('.', ',')}</Text>
    </View>
  )
}

export function TierPill({ tier }: { tier: 'rey' | 'aristocrata' | 'aspirante' | null | undefined }) {
  if (!tier) return null
  const labels = { rey: '👑 Rey', aristocrata: '🏆 Aristócrata', aspirante: '⭐ Aspirante' } as const
  const col = TIER_COLORS[tier]
  return <Pill label={labels[tier]} color={col} bg={`${col}24`} />
}

export function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={{ flex: 1, minWidth: '45%', gap: 3 }}>
      <Txt v="label">{label}</Txt>
      <Txt v="heading" style={color ? { color } : undefined}>{value}</Txt>
    </View>
  )
}
