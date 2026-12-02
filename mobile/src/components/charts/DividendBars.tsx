import { useState } from 'react'
import { View } from 'react-native'
import Svg, { G, Rect, Text as SvgText } from 'react-native-svg'
import { colors, font } from '@/lib/theme'
import { fmtNum } from '@/lib/format'

export type DivPoint = { year: number; dps: number; growth: number | null; partial: boolean }

// Dividendo por acción de cada año. Barras verdes si subió, ámbar si se mantuvo/bajó, y el año
// en curso (parcial) con trama más suave. Los valores van escritos sobre cada barra: se leen sin
// tocar nada.
export function DividendBars({ data, height = 190 }: { data: DivPoint[]; height?: number }) {
  const [w, setW] = useState(0)
  const rows = data.slice(-8)
  const padB = 24, padT = 22
  const max = Math.max(...rows.map(r => r.dps), 0.0001)
  const slot = w && rows.length ? w / rows.length : 0
  const bw = Math.min(34, slot * 0.62)
  return (
    <View onLayout={e => setW(e.nativeEvent.layout.width)} style={{ height }}>
      {w ? (
        <Svg width={w} height={height}>
          {rows.map((r, i) => {
            const h = Math.max(3, (r.dps / max) * (height - padB - padT))
            const x = i * slot + (slot - bw) / 2
            const y = height - padB - h
            const up = r.growth == null ? true : r.growth > 0
            const fill = r.partial ? colors.accent : up ? colors.positive : colors.warning
            return (
              <G key={r.year}>
                <Rect x={x} y={y} width={bw} height={h} rx={6} fill={fill} opacity={r.partial ? 0.45 : 0.92} />
                <SvgText x={x + bw / 2} y={y - 6} fontSize={11.5} fontFamily={font.bold} fill={colors.textStrong} textAnchor="middle">{fmtNum(r.dps, r.dps < 1 ? 2 : 2)}</SvgText>
                <SvgText x={x + bw / 2} y={height - 6} fontSize={11} fontFamily={font.medium} fill={colors.muted} textAnchor="middle">{String(r.year).slice(2) ? `'${String(r.year).slice(2)}${r.partial ? '*' : ''}` : ''}</SvgText>
              </G>
            )
          })}
        </Svg>
      ) : null}
    </View>
  )
}
