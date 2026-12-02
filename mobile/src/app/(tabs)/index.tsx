import { useMemo, useState } from 'react'
import { FlatList, RefreshControl, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Card, ErrorState, Segmented, Skeleton, Txt } from '@/components/ui'
import { ScoreRing } from '@/components/company'
import { useApi } from '@/lib/api'
import { colors, space } from '@/lib/theme'
import { fmtPct, fmtPrice } from '@/lib/format'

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
  const up = (m.changePct ?? 0) >= 0
  return (
    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md }}>
      <Txt style={{ fontSize: 26 }}>{m.flag}</Txt>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="heading" numberOfLines={1}>{m.name}</Txt>
        <Txt v="small" numberOfLines={1}>
          {m.country}{m.avgYield != null ? `  ·  Yield ${fmtPct(m.avgYield * 100, 1)}` : ''}
        </Txt>
        {m.opportunities ? <Txt v="small" style={{ color: colors.orange }}>● {m.opportunities} en zona de compra</Txt> : null}
      </View>
      <View style={{ alignItems: 'flex-end', gap: 2 }}>
        <Txt v="body" style={{ color: colors.textStrong }}>{fmtPrice(m.price)}</Txt>
        <Txt v="small" style={{ color: m.changePct == null ? colors.faint : up ? colors.positive : colors.negative }}>{fmtPct(m.changePct, 2, true)}</Txt>
      </View>
      <ScoreRing score={m.score} />
    </Card>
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

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
      <FlatList
        data={loading ? [] : rows}
        keyExtractor={m => m.symbol}
        renderItem={({ item }) => <MarketRow m={item} />}
        ItemSeparatorComponent={() => <View style={{ height: space.sm }} />}
        contentContainerStyle={{ padding: space.lg, paddingBottom: space.xxl * 2 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} colors={[colors.accent]} progressBackgroundColor={colors.bgElev} />}
        ListHeaderComponent={
          <View style={{ gap: space.md, marginBottom: space.md }}>
            <View>
              <Txt v="title">Mercados</Txt>
              <Txt v="small">{data ? `${data.count} índices · ordenados por Score DGI` : 'Cargando…'}</Txt>
            </View>
            <Segmented options={REGIONS} value={region} onChange={setRegion} />
            {error && !data ? <ErrorState message={error} onRetry={refresh} /> : null}
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <View style={{ gap: space.sm }}>{Array.from({ length: 7 }).map((_, i) => <Skeleton key={i} h={74} r={16} />)}</View>
          ) : undefined
        }
      />
    </View>
  )
}
