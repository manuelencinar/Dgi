import { View } from 'react-native'
import { router } from 'expo-router'
import { Card, ErrorState, Pill, Screen, Skeleton, Txt } from '@/components/ui'
import { LogoAvatar } from '@/components/company'
import { LoginGate } from '@/components/gate'
import { useAuth } from '@/hooks/auth'
import { useApi } from '@/lib/api'
import { colors, space } from '@/lib/theme'
import { fmtNum, fmtPct } from '@/lib/format'

type Pos = {
  ticker: string; name: string; isFund: boolean; currency: string; shares: number; avgCost: number; price: number | null
  valueEUR: number | null; gainEUR: number | null; gainPct: number | null; weightPct: number | null
  yieldOnCost: number | null; currentYield: number | null; annualIncomeEUR: number | null
}
type Resp = {
  empty: boolean; positions: Pos[]
  summary: { totalValueEUR: number; totalCostEUR: number; gainEUR: number; gainPct: number | null; yieldOnCost: number | null; netAnnualIncomeEUR: number; count: number } | null
}

const eur = (v: number | null | undefined, d = 0) =>
  v == null || !isFinite(v) ? '—' : `${new Intl.NumberFormat('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d }).format(v)} €`
const tone = (v: number | null | undefined) => (v == null ? colors.faint : v >= 0 ? colors.positive : colors.negative)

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
          <View style={{ gap: space.md }}><Skeleton h={150} r={20} />{[0, 1, 2, 3].map(i => <Skeleton key={i} h={76} r={16} />)}</View>
        ) : data?.empty ? (
          <Card style={{ alignItems: 'center', gap: space.sm, paddingVertical: space.xxl }}>
            <Txt v="heading">Aún no tienes posiciones</Txt>
            <Txt v="small" style={{ textAlign: 'center' }}>Añade tus compras desde la web (everdiv.com) y aparecerán aquí al instante.</Txt>
          </Card>
        ) : s ? (
          <>
            <Card style={{ gap: space.md, backgroundColor: colors.bgElev }}>
              <Txt v="label">Valor total</Txt>
              <Txt v="big">{eur(s.totalValueEUR)}</Txt>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Txt v="body" style={{ color: tone(s.gainEUR), fontWeight: '700' }}>{s.gainEUR >= 0 ? '+' : ''}{eur(s.gainEUR)}</Txt>
                <Pill label={fmtPct(s.gainPct, 1, true)} color={tone(s.gainPct)} bg={(s.gainPct ?? 0) >= 0 ? colors.positiveBg : colors.negativeBg} />
              </View>
              <View style={{ flexDirection: 'row', gap: space.lg, marginTop: 4 }}>
                <View style={{ flex: 1, gap: 2 }}><Txt v="label">Renta anual neta</Txt><Txt v="heading" style={{ color: colors.positive }}>{eur(s.netAnnualIncomeEUR)}</Txt></View>
                <View style={{ flex: 1, gap: 2 }}><Txt v="label">Yield sobre coste</Txt><Txt v="heading">{fmtPct(s.yieldOnCost, 2)}</Txt></View>
              </View>
            </Card>

            <Txt v="label" style={{ marginTop: space.sm }}>{s.count} posiciones</Txt>
            {data!.positions.map(p => (
              <Card
                key={p.ticker}
                onPress={p.isFund ? undefined : () => router.push({ pathname: '/empresa/[ticker]', params: { ticker: p.ticker } })}
                style={{ gap: space.sm, paddingVertical: space.md }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                  <LogoAvatar ticker={p.ticker} name={p.name} size={40} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Txt v="heading" numberOfLines={1}>{p.name}</Txt>
                    <Txt v="small">{fmtNum(p.shares, p.shares % 1 ? 2 : 0)} acc. · coste {fmtNum(p.avgCost, 2)} {p.currency}</Txt>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 2 }}>
                    <Txt v="heading">{eur(p.valueEUR)}</Txt>
                    <Txt v="small" style={{ color: tone(p.gainPct), fontWeight: '700' }}>{fmtPct(p.gainPct, 1, true)}</Txt>
                  </View>
                </View>
                <View style={{ height: 5, borderRadius: 3, backgroundColor: colors.surface2, overflow: 'hidden' }}>
                  <View style={{ width: `${Math.min(100, p.weightPct ?? 0)}%`, height: '100%', backgroundColor: colors.accent, borderRadius: 3 }} />
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Txt v="small">Peso {fmtPct(p.weightPct, 1)}</Txt>
                  <Txt v="small">Yield {fmtPct(p.currentYield, 2)} · YoC {fmtPct(p.yieldOnCost, 2)}</Txt>
                </View>
              </Card>
            ))}
          </>
        ) : null}
      </View>
    </Screen>
  )
}
