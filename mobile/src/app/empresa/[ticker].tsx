import { useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { router, useLocalSearchParams } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import * as Haptics from 'expo-haptics'
import { Card, Delta, ErrorState, Kpi, Pill, SectionHeader, Segmented, Skeleton, Txt } from '@/components/ui'
import { LogoAvatar, ScoreRing, TierPill } from '@/components/company'
import { PriceChart } from '@/components/charts/PriceChart'
import { DividendBars, type DivPoint } from '@/components/charts/DividendBars'
import { useApi } from '@/lib/api'
import { colors, font, NUM, radius, scoreColor, space } from '@/lib/theme'
import { fmtDate, fmtNum, fmtPct, fmtPrice } from '@/lib/format'

type Company = {
  ticker: string; name: string; country: string; currency: string; sector: string | null; superSector: string | null
  price: number | null; change: number | null; changePct: number | null
  yield: number | null; dps: number | null; low52: number | null; high52: number | null
  streak: number; tier: { id: 'rey' | 'aristocrata' | 'aspirante' } | null; cagr5: number | null; pays: boolean | null
  nextExDate: string | null; nextPayDate: string | null; nextEarnings: string | null
  description: string | null; divHistory: DivPoint[]
  locked: boolean; kingFree: boolean; plan: 'free' | 'premium'
  position: { shares: number; avgCost: number } | null
  score?: { total: number | null; categories: { key: string; name: string; score: number | null }[]; penalties: string[]; bonuses: string[] } | null
  valuation?: { intrinsic: number | null; marginOfSafety: number | null; method: string | null } | null
  moat?: string | null
  safety?: { score: number | null; grade: string | null; color: string | null } | null
}
type Chart = { timestamps: number[]; closes: number[] }
type Range = '1M' | '3M' | '6M' | '1A' | '3A' | '5A'
const RANGES: { id: Range; label: string }[] = ['1M', '3M', '6M', '1A', '3A', '5A'].map(r => ({ id: r as Range, label: r }))
const MOAT: Record<string, string> = { wide: 'Foso ancho', narrow: 'Foso estrecho', none: 'Sin foso' }

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View>
      <SectionHeader title={title} />
      <Card style={{ gap: space.md }}>{children}</Card>
    </View>
  )
}

function Bar({ label, value }: { label: string; value: number | null }) {
  const col = scoreColor(value)
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Txt v="body">{label}</Txt>
        <Txt v="body" style={{ color: col, fontWeight: '700' }}>{value == null ? '—' : fmtNum(value, 1)}</Txt>
      </View>
      <View style={{ height: 7, borderRadius: 4, backgroundColor: colors.surface2, overflow: 'hidden' }}>
        <View style={{ width: `${Math.max(0, Math.min(100, ((value ?? 0) / 10) * 100))}%`, height: '100%', backgroundColor: col, borderRadius: 4 }} />
      </View>
    </View>
  )
}

export default function EmpresaScreen() {
  const insets = useSafeAreaInsets()
  const { ticker } = useLocalSearchParams<{ ticker: string }>()
  const t = String(ticker ?? '')
  const [range, setRange] = useState<Range>('1A')
  const [scrubbing, setScrubbing] = useState(false)

  const co = useApi<Company>(t ? `/api/mobile/v1/company/${encodeURIComponent(t)}` : null)
  const ch = useApi<Chart>(t ? `/api/empresa/${encodeURIComponent(t)}/chart?range=${range}` : null)
  const c = co.data

  const up = (c?.changePct ?? 0) >= 0
  const pos = c?.position
  const posPct = pos && c?.price ? (c.price / pos.avgCost - 1) * 100 : null

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
      {/* Barra superior */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.sm, height: 52 }}>
        <Pressable onPress={() => { Haptics.selectionAsync(); router.back() }} hitSlop={10} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="chevron-back" size={26} color={colors.textStrong} />
        </Pressable>
        <Txt v="heading" numberOfLines={1} style={{ flex: 1 }}>{t}</Txt>
        <Txt v="small" style={{ paddingRight: space.md }}>{c?.country ?? ''}</Txt>
      </View>

      <ScrollView
        scrollEnabled={!scrubbing}
        contentContainerStyle={{ padding: space.lg, paddingBottom: space.xxl * 2, gap: space.md }}
        showsVerticalScrollIndicator={false}
      >
        {co.error && !c ? <ErrorState message={co.error} onRetry={co.refresh} /> : null}

        {/* Cabecera */}
        {c ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <LogoAvatar ticker={c.ticker} name={c.name} size={56} />
            <View style={{ flex: 1, gap: 6 }}>
              <Txt v="title" style={{ fontSize: 22 }} numberOfLines={2}>{c.name}</Txt>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {c.tier ? <TierPill tier={c.tier.id} /> : null}
                {c.sector ? <Pill label={c.sector} /> : null}
                {c.moat && MOAT[c.moat] ? <Pill label={MOAT[c.moat]} color={colors.positive} bg={colors.positiveBg} /> : null}
              </View>
            </View>
          </View>
        ) : co.loading ? (
          <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
            <Skeleton w={56} h={56} r={28} /><View style={{ flex: 1, gap: 8 }}><Skeleton h={22} w="70%" /><Skeleton h={14} w="40%" /></View>
          </View>
        ) : null}

        {/* Precio + gráfico */}
        <Card style={{ gap: space.md }}>
          {c ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Text style={[{ fontFamily: font.black, fontSize: 36, color: colors.textStrong, letterSpacing: -0.8 }, NUM]}>{fmtPrice(c.price)}</Text>
              <View style={{ gap: 4 }}>
                <Delta value={c.changePct} size="lg" />
                <Txt v="small" style={{ fontSize: 12 }}>{c.currency}</Txt>
              </View>
            </View>
          ) : <Skeleton h={38} w="55%" />}
          <Segmented options={RANGES} value={range} onChange={setRange} />
          {ch.data?.closes?.length ? (
            <PriceChart timestamps={ch.data.timestamps} closes={ch.data.closes} range={range} currency={c?.currency} onScrubChange={setScrubbing} />
          ) : ch.loading ? (
            <Skeleton h={240} r={14} />
          ) : (
            <Txt v="small" style={{ paddingVertical: space.xl, textAlign: 'center' }}>Historial de precios pendiente de carga</Txt>
          )}
        </Card>

        {c ? (
          <>
            {/* Tu posición */}
            {pos ? (
              <Card style={{ backgroundColor: colors.accentBg, borderColor: 'transparent', gap: 4 }}>
                <Txt v="label" style={{ color: colors.accent }}>Tu posición</Txt>
                <Txt v="heading">{fmtNum(pos.shares, 0)} acciones · coste medio {fmtPrice(pos.avgCost, c.currency)}</Txt>
                {posPct != null ? <Txt v="small" style={{ color: posPct >= 0 ? colors.positive : colors.negative }}>{fmtPct(posPct, 1, true)} desde tu compra</Txt> : null}
              </Card>
            ) : null}

            {/* Datos clave */}
            <Section title="Dividendo">
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                <Kpi grid label="Yield" value={fmtPct(c.yield != null ? c.yield * 100 : null, 2)} color={colors.positive} />
                <Kpi grid label="Dividendo / acción" value={fmtPrice(c.dps, c.currency)} />
                <Kpi grid label="Racha de subidas" value={c.streak ? `${c.streak} años` : '—'} />
                <Kpi grid label="Crecimiento 5 años" value={fmtPct(c.cagr5, 1)} />
                <Kpi grid label="Próximo pago" value={fmtDate(c.nextPayDate)} />
                <Kpi grid label="Próximos resultados" value={fmtDate(c.nextEarnings)} />
              </View>
              {c.low52 != null && c.high52 != null && c.price != null ? (
                <View style={{ gap: 6 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Txt v="small">Mín 52 s · {fmtPrice(c.low52)}</Txt><Txt v="small">Máx 52 s · {fmtPrice(c.high52)}</Txt>
                  </View>
                  <View style={{ height: 7, borderRadius: 4, backgroundColor: colors.surface2 }}>
                    <View style={{ position: 'absolute', left: `${Math.max(0, Math.min(100, ((c.price - c.low52) / (c.high52 - c.low52 || 1)) * 100))}%`, top: -3, width: 13, height: 13, borderRadius: 7, backgroundColor: colors.positive, marginLeft: -6 }} />
                  </View>
                </View>
              ) : null}
            </Section>

            {c.divHistory.length > 1 ? (
              <Section title="Historial de dividendos">
                <DividendBars data={c.divHistory} />
              </Section>
            ) : null}

            {/* Análisis premium (el servidor no envía estos datos a usuarios free) */}
            {c.locked ? (
              <Card style={{ alignItems: 'center', gap: space.sm, paddingVertical: space.xl }}>
                <Ionicons name="lock-closed" size={26} color={colors.accent} />
                <Txt v="heading">Análisis completo con Premium</Txt>
                <Txt v="small" style={{ textAlign: 'center' }}>Score DGI con sus 4 dimensiones, valoración, margen de seguridad y seguridad del dividendo.</Txt>
              </Card>
            ) : (
              <>
                {c.kingFree ? <Pill label="👑 Ficha completa gratis: es un Rey del dividendo" color={colors.warning} bg={colors.warningBg} /> : null}
                {c.score ? (
                  <Section title="Score DGI">
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
                      <ScoreRing score={c.score.total} size={78} stroke={7} />
                      <View style={{ flex: 1, gap: space.md }}>
                        {c.score.categories.map(k => <Bar key={k.key} label={k.name} value={k.score} />)}
                      </View>
                    </View>
                    {c.score.penalties.length ? <Txt v="small" style={{ color: colors.negative }}>Penalizaciones: {c.score.penalties.join(' · ')}</Txt> : null}
                    {c.score.bonuses.length ? <Txt v="small" style={{ color: colors.positive }}>Tendencias positivas: {c.score.bonuses.join(' · ')}</Txt> : null}
                  </Section>
                ) : null}
                {c.valuation ? (
                  <Section title="Valoración">
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                      <Kpi grid label="Valor intrínseco" value={fmtPrice(c.valuation.intrinsic, c.currency)} />
                      <Kpi grid
                        label="Margen de seguridad"
                        value={fmtPct(c.valuation.marginOfSafety, 0, true)}
                        color={c.valuation.marginOfSafety == null ? undefined : c.valuation.marginOfSafety >= 0 ? colors.positive : colors.negative}
                      />
                    </View>
                    {c.valuation.method ? <Txt v="small">Método: {c.valuation.method}</Txt> : null}
                  </Section>
                ) : null}
                {c.safety ? (
                  <Section title="Seguridad del dividendo">
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                      <Txt v="big" style={{ color: c.safety.color ?? colors.text }}>{c.safety.score ?? '—'}</Txt>
                      <View style={{ gap: 2 }}><Txt v="heading">{c.safety.grade ?? ''}</Txt><Txt v="small">sobre 100 · riesgo de recorte</Txt></View>
                    </View>
                  </Section>
                ) : null}
              </>
            )}

            {c.description ? (
              <Section title="A qué se dedica"><Txt v="body">{c.description}</Txt></Section>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </View>
  )
}

void radius
