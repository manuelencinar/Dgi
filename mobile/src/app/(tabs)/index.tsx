import { useMemo, useState } from 'react'
import { FlatList, RefreshControl, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Delta, ErrorState, Group, Kpi, Row, ScoreBadge, Segmented, Skeleton, Txt } from '@/components/ui'
import { useApi } from '@/lib/api'
import { colors, font, NUM, space } from '@/lib/theme'
import { fmtNum, fmtPct, fmtPrice } from '@/lib/format'

type Market = {
  symbol: string; name: string; country: string; flag: string; region: string
  price: number | null; changePct: number | null; currency: string | null
  score: number | null; avgYield: number | null; opportunities: number | null
}
type Resp = { items: Market[]; count: number }
type Region = 'all' | 'América' | 'Europa' | 'Asia-Pacífico'

const REGIONS: { id: Region; label: string }[] = [
  { id: 'all', label: 'Todos' }, { id: 'América', label: 'América' }, { id: 'Europa', label: 'Europa' }, { id: 'Asia-Pacífico', label: 'Asia' },
]

function MarketRow({ m }: { m: Market }) {
  return (
    <Row>
      <View style={{ width: 30, alignItems: 'center' }}><Text style={{ fontSize: 24 }}>{m.flag}</Text></View>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="heading" numberOfLines={1} style={{ fontSize: 15.5 }}>{m.name}</Txt>
        <Txt v="small" numberOfLines={1} style={{ fontSize: 12.5 }}>
          {m.country}{m.avgYield != null ? `  ·  Yield ${fmtPct(m.avgYield * 100, 1)}` : ''}
        </Txt>
        {m.opportunities ? (
          <Text style={{ fontFamily: font.semibold, fontSize: 12, color: colors.orange }}>● {m.opportunities} en zona de compra</Text>
        ) : null}
      </View>
      <View style={{ alignItems: 'flex-end', gap: 4 }}>
        <Text style={[{ fontFamily: font.bold, fontSize: 15, color: colors.textStrong }, NUM]}>{fmtPrice(m.price)}</Text>
        <Delta value={m.changePct} size="sm" />
      </View>
      <ScoreBadge score={m.score} />
    </Row>
  )
}

export default function MercadosScreen() {
  const insets = useSafeAreaInsets()
  const { data, error, loading, refreshing, refresh } = useApi<Resp>('/api/mobile/v1/markets')
  const [region, setRegion] = useState<Region>('all')

  const rows = useMemo(() => {
    const r = (data?.items ?? []).filter(m => region === 'all' || m.region === region)
    return [...r].sort((a, b) => (b.score ?? -1) - (a.score ?? -1))
  }, [data, region])

  const stats = useMemo(() => {
    const all = data?.items ?? []
    const scored = all.filter(m => m.score != null)
    const avg = scored.length ? scored.reduce((s, m) => s + (m.score as number), 0) / scored.length : null
    const opp = all.reduce((s, m) => s + (m.opportunities ?? 0), 0)
    return { avg, opp, n: all.length }
  }, [data])

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
      <FlatList
        data={loading ? [] : [rows]}
        keyExtractor={() => 'list'}
        renderItem={({ item }) => <Group>{item.map(m => <MarketRow key={m.symbol} m={m} />)}</Group>}
        contentContainerStyle={{ padding: space.lg, paddingBottom: space.xxl * 2 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} colors={[colors.accent]} progressBackgroundColor={colors.bgElev} />}
        ListHeaderComponent={
          <View style={{ gap: space.md, marginBottom: space.md }}>
            <View>
              <Txt v="title">Mercados</Txt>
              <Txt v="small">Índices globales ordenados por Score DGI</Txt>
            </View>
            {data ? (
              <View style={{ flexDirection: 'row', gap: space.sm }}>
                <Kpi label="Índices" value={String(stats.n)} />
                <Kpi label="Score medio" value={fmtNum(stats.avg, 1)} color={colors.warning} />
                <Kpi label="Zona compra" value={String(stats.opp)} color={colors.orange} />
              </View>
            ) : null}
            <Segmented options={REGIONS} value={region} onChange={setRegion} />
            {error && !data ? <ErrorState message={error} onRetry={refresh} /> : null}
          </View>
        }
        ListEmptyComponent={
          loading ? <Skeleton h={420} r={14} /> : undefined
        }
      />
    </View>
  )
}
