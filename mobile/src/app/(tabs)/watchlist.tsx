import { Text, View } from 'react-native'
import { router } from 'expo-router'
import { Card, Delta, ErrorState, Group, Pill, Row, Screen, ScoreBadge, Skeleton, Txt } from '@/components/ui'
import { LogoAvatar } from '@/components/company'
import { LoginGate } from '@/components/gate'
import { useAuth } from '@/hooks/auth'
import { useApi } from '@/lib/api'
import { colors, font, NUM, space } from '@/lib/theme'
import { fmtPct, fmtPrice } from '@/lib/format'

type Item = {
  id: string; ticker: string; name: string; currency: string; currentPrice: number | null; changePct: number | null
  score: number | null; yld: number | null; targetPrice: number | null; alertPrice: boolean
  proximity: { inZone: boolean; pct: number } | null
}

export default function WatchlistScreen() {
  const { me } = useAuth()
  const { data, error, loading, refreshing, refresh } = useApi<{ items: Item[]; count: number }>(me.authed ? '/api/mobile/v1/watchlist' : null)

  return (
    <Screen onRefresh={me.authed ? refresh : undefined} refreshing={refreshing}>
      <View style={{ gap: space.md }}>
        <Txt v="title">Watchlist</Txt>
        {!me.authed ? (
          <LoginGate icon="eye" title="Sigue las empresas que te interesan" text="Entra para ver tu lista de seguimiento con precio objetivo y avisos cuando entren en zona de compra." />
        ) : error && !data ? (
          <ErrorState message={error} onRetry={refresh} />
        ) : loading && !data ? (
          <View style={{ gap: space.sm }}>{[0, 1, 2, 3].map(i => <Skeleton key={i} h={82} r={16} />)}</View>
        ) : !data?.items.length ? (
          <Card style={{ alignItems: 'center', gap: space.sm, paddingVertical: space.xxl }}>
            <Txt v="heading">Tu watchlist está vacía</Txt>
            <Txt v="small" style={{ textAlign: 'center' }}>Añade empresas desde su ficha en la web y aparecerán aquí.</Txt>
          </Card>
        ) : (
          <Group>
            {data.items.map(it => (
              <Row key={it.id} onPress={() => router.push({ pathname: '/empresa/[ticker]', params: { ticker: it.ticker } })}>
                <LogoAvatar ticker={it.ticker} name={it.name} size={40} />
                <View style={{ flex: 1, gap: 4 }}>
                  <Txt v="heading" numberOfLines={1} style={{ fontSize: 15.5 }}>{it.name}</Txt>
                  {it.targetPrice != null ? (
                    it.proximity?.inZone
                      ? <Pill label="● En zona de compra" color={colors.positive} bg={colors.positiveBg} />
                      : <Txt v="small" style={{ fontSize: 12.5 }}>Objetivo {fmtPrice(it.targetPrice)}{it.proximity ? ` · a ${fmtPct(it.proximity.pct, 1)}` : ''}</Txt>
                  ) : <Txt v="small" style={{ fontSize: 12.5 }}>Yield {fmtPct(it.yld, 2)}</Txt>}
                </View>
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <Text style={[{ fontFamily: font.bold, fontSize: 15.5, color: colors.textStrong }, NUM]}>{fmtPrice(it.currentPrice)}</Text>
                  <Delta value={it.changePct} size="sm" />
                </View>
                <ScoreBadge score={it.score} />
              </Row>
            ))}
          </Group>
        )}
      </View>
    </Screen>
  )
}
