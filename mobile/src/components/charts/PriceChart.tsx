import { useMemo, useRef, useState } from 'react'
import { PanResponder, View } from 'react-native'
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg'
import * as Haptics from 'expo-haptics'
import { colors, font } from '@/lib/theme'
import { fmtPrice } from '@/lib/format'
import { Txt } from '../ui'

type Props = {
  timestamps: number[]            // segundos UNIX
  closes: number[]
  range: string
  currency?: string | null
  height?: number
  onScrubChange?: (active: boolean) => void   // el padre desactiva su scroll mientras se arrastra el dedo
}

const PAD = { top: 12, right: 8, bottom: 24, left: 44 }

function dateLabel(ts: number, range: string) {
  const d = new Date(ts * 1000)
  return range === '1A' || range === '3A' || range === '5A'
    ? d.toLocaleDateString('es-ES', { month: 'short', year: '2-digit' })
    : d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
}

// Gráfico de precio a tamaño real (nada de escalar un viewBox): arrastrar el dedo mueve la guía
// con vibración suave. Es el gráfico que en la web se veía diminuto en móvil.
export function PriceChart({ timestamps, closes, range, currency, height = 240, onScrubChange }: Props) {
  const [w, setW] = useState(0)
  const [idx, setIdx] = useState<number | null>(null)
  const last = useRef<number | null>(null)

  const geo = useMemo(() => {
    if (!w || closes.length < 2) return null
    const lo = Math.min(...closes), hi = Math.max(...closes)
    const pad = (hi - lo || 1) * 0.07
    const min = lo - pad, max = hi + pad
    const iw = w - PAD.left - PAD.right, ih = height - PAD.top - PAD.bottom
    const x = (i: number) => PAD.left + (i / (closes.length - 1)) * iw
    const y = (v: number) => PAD.top + ih - ((v - min) / (max - min)) * ih
    const line = closes.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ')
    const base = PAD.top + ih
    const area = `${line} L${x(closes.length - 1).toFixed(1)} ${base} L${PAD.left} ${base} Z`
    const ticks = [0, 1 / 3, 2 / 3, 1].map(t => ({ y: y(lo + t * (hi - lo)), label: fmtPrice(lo + t * (hi - lo)) }))
    const xl = [0, 0.5, 1].map(t => {
      const i = Math.round(t * (closes.length - 1))
      return { x: x(i), label: dateLabel(timestamps[i], range), anchor: t === 0 ? 'start' : t === 1 ? 'end' : 'middle' } as const
    })
    return { x, y, line, area, ticks, xl, iw, base, lo, hi }
  }, [w, closes, timestamps, range, height])

  const pan = useMemo(() => {
    const move = (px: number) => {
      if (!geo) return
      const i = Math.min(closes.length - 1, Math.max(0, Math.round(((px - PAD.left) / geo.iw) * (closes.length - 1))))
      if (i !== last.current) {
        last.current = i
        setIdx(i)
        Haptics.selectionAsync()
      }
    }
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: e => { onScrubChange?.(true); move(e.nativeEvent.locationX) },
      onPanResponderMove: e => move(e.nativeEvent.locationX),
      onPanResponderRelease: () => { onScrubChange?.(false) },
      onPanResponderTerminate: () => { onScrubChange?.(false) },
    })
  }, [geo, closes.length, onScrubChange])

  const up = closes.length > 1 ? closes[closes.length - 1] >= closes[0] : true
  const col = up ? colors.positive : colors.negative
  const shown = idx != null && idx < closes.length ? idx : closes.length - 1
  const change = closes.length > 1 ? (closes[shown] / closes[0] - 1) * 100 : 0

  return (
    <View>
      {/* En reposo: variación del periodo. Al arrastrar el dedo: precio y fecha del punto. */}
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, marginBottom: 8, minHeight: 30 }}>
        {idx != null ? (
          <>
            <Txt v="title" style={{ fontSize: 22 }}>{fmtPrice(closes[shown], currency)}</Txt>
            <Txt v="small">{dateLabel(timestamps[shown], range)}</Txt>
          </>
        ) : null}
        <Txt v="small" style={{ color: change >= 0 ? colors.positive : colors.negative, fontFamily: font.bold, fontSize: 14 }}>
          {change >= 0 ? '▲' : '▼'} {Math.abs(change).toFixed(1).replace('.', ',')}%
        </Txt>
        <Txt v="small">{idx != null ? 'desde el inicio' : 'en el periodo'}</Txt>
      </View>

      <View onLayout={e => setW(e.nativeEvent.layout.width)} style={{ height }} {...pan.panHandlers}>
        {geo ? (
          <Svg width={w} height={height}>
            <Defs>
              <LinearGradient id="g" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={col} stopOpacity="0.28" />
                <Stop offset="1" stopColor={col} stopOpacity="0" />
              </LinearGradient>
            </Defs>
            {geo.ticks.map((t, i) => (
              <G key={i}>
                <Line x1={PAD.left} x2={w - PAD.right} y1={t.y} y2={t.y} stroke={colors.border} strokeWidth={1} strokeDasharray="2 5" />
                <SvgText x={PAD.left - 8} y={t.y + 4} fontSize={11} fontFamily={font.medium} fill={colors.muted} textAnchor="end">{t.label}</SvgText>
              </G>
            ))}
            <Path d={geo.area} fill="url(#g)" />
            <Path d={geo.line} stroke={col} strokeWidth={2.4} fill="none" strokeLinejoin="round" strokeLinecap="round" />
            {geo.xl.map((l, i) => (
              <SvgText key={i} x={l.x} y={height - 6} fontSize={11} fontFamily={font.medium} fill={colors.muted} textAnchor={l.anchor}>{l.label}</SvgText>
            ))}
            {idx != null ? (
              <G>
                <Line x1={geo.x(shown)} x2={geo.x(shown)} y1={PAD.top} y2={geo.base} stroke={colors.muted} strokeWidth={1} strokeDasharray="3 3" />
                <Circle cx={geo.x(shown)} cy={geo.y(closes[shown])} r={6} fill={col} stroke={colors.bg} strokeWidth={2.5} />
              </G>
            ) : (
              <Circle cx={geo.x(closes.length - 1)} cy={geo.y(closes[closes.length - 1])} r={4.5} fill={col} stroke={colors.bg} strokeWidth={2} />
            )}
          </Svg>
        ) : null}
      </View>
    </View>
  )
}
