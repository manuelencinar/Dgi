import { Text, View } from 'react-native'
import { router } from 'expo-router'
import { LinearGradient } from 'expo-linear-gradient'
import { Card, Delta, ErrorState, Group, Row, Screen, SectionHeader, Skeleton, Txt } from '@/components/ui'
import { LogoAvatar } from '@/components/company'
import { LoginGate } from '@/components/gate'
import { useAuth } from '@/hooks/auth'
import { useApi } from '@/lib/api'
import { colors, font, NUM, radius, space } from '@/lib/theme'
import { fmtEUR, fmtNum, fmtPct } from '@/lib/format'

type Pos = {
  ticker: string; name: string; isFund: boolean; currency: string; shares: number; avgCost: number; price: number | null
  valueEUR: number | null; gainEUR: number | null; gainPct: number | null; weightPct: number | null
  yieldOnCost: number | null; currentYield: number | null; annualIncomeEUR: number | null; sector: string | null
}
type Resp = {
  empty: boolean; positions: Pos[]
  summary: { totalValueEUR: number; totalCostEUR: number; gainEUR: number; gainPct: number | null; yieldOnCost: number | null; netAnnualIncomeEUR: number; count: number } | null
}

const eur = (v: number | null | undefined, d = 0) => fmtEUR(v, d)
const PALETTE = [colors.accent, colors.positive, colors.warning, colors.blue, colors.purple, colors.orange, '#f472b6', '#22d3ee']

function Mini({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={{ flex: 1, gap: 3 }}>
      <Txt v="label" style={{ fontSize: 10.5 }}>{label}</Txt>
      <Text style={[{ fontFamily: font.bold, fontSize: 16, color: color ?? colors.textStrong }, NUM]}>{value}</Text>
    </View>
  )
}

// Reparto por sector: barra apilada + leyenda con %.
function Allocation({ positions }: { positions: Pos[] }) {
  const by = new Map<string, number>()
  for (const p of positions) by.set(p.sector || 'Otros', (by.get(p.sector || 'Otros') ?? 0) + (p.weightPct ?? 0))
  const rows = [...by.entries()].map(([name, v]) => ({ name, v })).sort((a, b) => b.v - a.v)
  const total = rows.reduce((s, r) => s + r.v, 0) || 1
  return (
    <Card style={{ gap: space.md }}>
      <View style={{ flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', gap: 2 }}>
        {rows.map((r, i) => <View key={r.name} style={{ flex: r.v / total, backgroundColor: PALETTE[i % PALETTE.length], borderRadius: 2 }} />)}
      </View>
      <View style={{ gap: 9 }}>
        {rows.slice(0, 6).map((r, i) => (
          <View key={r.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: PALETTE[i % PALETTE.length] }} />
            <Txt v="body" style={{ flex: 1, fontSize: 14 }} numberOfLines={1}>{r.name}</Txt>
            <Text style={[{ fontFamily: font.bold, fontSize: 14, color: colors.textStrong }, NUM]}>{fmtPct((r.v / total) * 100, 1)}</Text>
          </View>
        ))}
      </View>
    </Card>
  )
}

export default function CarteraScreen() {
  const { me } = useAuth()
  const { data, error, loading, refreshing, refresh } = useApi<Resp>(me.authed ? '/api/mobile/v1/portfolio' : null)
  const s = data?.summary

  return (
    <Screen onRefresh={me.authed ? refresh : undefined} refreshing={refreshing}>
      <View style={{ gap: space.md }}>
        <Txt v="title">Cartera</Txt>

        {!me.authed ? (
          <LoginGate icon="briefcase" title="Tu cartera, siempre a mano" text="Entra para ver el valor de tu cartera, la renta que generan tus dividendos y cómo evoluciona cada posición." />
        ) : error && !data ? (
          <ErrorState message={error} onRetry={refresh} />
        ) : loading && !data ? (
          <View style={{ gap: space.md }}><Skeleton h={176} r={20} /><Skeleton h={120} r={14} /><Skeleton h={300} r={14} /></View>
        ) : data?.empty ? (
          <Card style={{ alignItems: 'center', gap: space.sm, paddingVertical: space.xxl }}>
            <Txt v="heading">Aún no tienes posiciones</Txt>
            <Txt v="small" style={{ textAlign: 'center' }}>Añade tus compras desde la web (everdiv.com) y aparecerán aquí al instante.</Txt>
          </Card>
        ) : s ? (
          <>
            <LinearGradient
              colors={['#1a2347', '#10172b', '#0d1322']}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
              style={{ borderRadius: radius.xl, padding: space.lg + 2, gap: space.md, borderWidth: 1, borderColor: colors.border }}
            >
              <Txt v="label" style={{ color: colors.muted }}>Valor de la cartera</Txt>
              <Text style={[{ fontFamily: font.black, fontSize: 38, color: colors.textStrong, letterSpacing: -1 }, NUM]}>{eur(s.totalValueEUR)}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Delta value={s.gainPct} size="lg" digits={1} />
                <Text style={[{ fontFamily: font.bold, fontSize: 15, color: (s.gainEUR ?? 0) >= 0 ? colors.positive : colors.negative }, NUM]}>
                  {(s.gainEUR ?? 0) >= 0 ? '+' : '−'}{eur(Math.abs(s.gainEUR))}
                </Text>
                <Txt v="small">desde tu compra</Txt>
              </View>
              <View style={{ height: 1, backgroundColor: colors.hairline, marginVertical: 2 }} />
              <View style={{ flexDirection: 'row', gap: space.md }}>
                <Mini label="Renta neta / año" value={eur(s.netAnnualIncomeEUR)} color={colors.positive} />
                <Mini label="Yield s/ coste" value={fmtPct(s.yieldOnCost, 2)} />
                <Mini label="Posiciones" value={String(s.count)} />
              </View>
            </LinearGradient>

            <SectionHeader title="Reparto por sector" />
            <Allocation positions={data!.positions} />

            <SectionHeader title={`Posiciones · ${s.count}`} />
            <Group>
              {data!.positions.map(p => (
                <Row key={p.ticker} onPress={p.isFund ? undefined : () => router.push({ pathname: '/empresa/[ticker]', params: { ticker: p.ticker } })}>
                  <LogoAvatar ticker={p.ticker} name={p.name} size={40} />
                  <View style={{ flex: 1, gap: 3 }}>
                    <Txt v="heading" numberOfLines={1} style={{ fontSize: 15.5 }}>{p.name}</Txt>
                    <Txt v="small" style={{ fontSize: 12.5 }} numberOfLines={1}>
                      {fmtNum(p.shares, p.shares % 1 ? 2 : 0)} acc. · Peso {fmtPct(p.weightPct, 1)} · Yield {fmtPct(p.currentYield, 1)}
                    </Txt>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <Text style={[{ fontFamily: font.bold, fontSize: 15.5, color: colors.textStrong }, NUM]}>{eur(p.valueEUR)}</Text>
                    <Delta value={p.gainPct} size="sm" digits={1} />
                  </View>
                </Row>
              ))}
            </Group>
          </>
        ) : null}
      </View>
    </Screen>
  )
}
