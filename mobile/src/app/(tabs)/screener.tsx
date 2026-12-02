import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import * as Haptics from 'expo-haptics'
import { Card, ErrorState, Segmented, Skeleton, Txt } from '@/components/ui'
import { LogoAvatar, ScoreRing, TierPill } from '@/components/company'
import { api } from '@/lib/api'
import { colors, font, radius, space } from '@/lib/theme'
import { fmtPct, fmtPrice } from '@/lib/format'

type Item = {
  t: string; n: string; c: string; s: string; cur: string; px: number | null
  y: number | null; sc: number | null; mos: number | null; streak: number | null
  tier: 'rey' | 'aristocrata' | 'aspirante' | null; safety: number | null
}
type Resp = { items: Item[]; total: number; offset: number; isSample: boolean; universe: number; plan: string }
type Sort = 'sc' | 'y' | 'mos' | 'streak'
const SORTS: { id: Sort; label: string }[] = [
  { id: 'sc', label: 'Nota' }, { id: 'y', label: 'Yield' }, { id: 'mos', label: 'Baratas' }, { id: 'streak', label: 'Racha' },
]
const PAGE = 30

function Row({ it }: { it: Item }) {
  return (
    <Card
      onPress={() => router.push({ pathname: '/empresa/[ticker]', params: { ticker: it.t } })}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md }}
    >
      <LogoAvatar ticker={it.t} name={it.n} size={42} />
      <View style={{ flex: 1, gap: 3 }}>
        <Txt v="heading" numberOfLines={1}>{it.n}</Txt>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Txt v="small">{it.t}</Txt>
          <TierPill tier={it.tier} />
        </View>
        <Txt v="small" numberOfLines={1}>
          Yield <Text style={{ color: colors.positive, fontFamily: font.bold }}>{fmtPct(it.y, 2)}</Text>
          {it.mos != null ? `  ·  MoS ${fmtPct(it.mos, 0, true)}` : ''}
          {it.streak ? `  ·  ${it.streak} años` : ''}
        </Txt>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 4 }}>
        <ScoreRing score={it.sc} size={44} />
        <Txt v="small" style={{ fontSize: 12 }}>{fmtPrice(it.px, null)}</Txt>
      </View>
    </Card>
  )
}

export default function ScreenerScreen() {
  const insets = useSafeAreaInsets()
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<Sort>('sc')
  const [items, setItems] = useState<Item[]>([])
  const [meta, setMeta] = useState<Pick<Resp, 'total' | 'isSample' | 'universe' | 'plan'> | null>(null)
  const [loading, setLoading] = useState(true)
  const [more, setMore] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const seq = useRef(0)

  const fetchPage = useCallback(async (offset: number, mode: 'replace' | 'append' | 'refresh') => {
    const id = ++seq.current
    if (mode === 'append') setMore(true)
    else if (mode === 'refresh') setRefreshing(true)
    else setLoading(true)
    try {
      const qs = `sort=${sort}&limit=${PAGE}&offset=${offset}${q.trim() ? `&q=${encodeURIComponent(q.trim())}` : ''}`
      const d = await api<Resp>(`/api/mobile/v1/screener?${qs}`)
      if (id !== seq.current) return
      setItems(prev => (mode === 'append' ? [...prev, ...d.items] : d.items))
      setMeta({ total: d.total, isSample: d.isSample, universe: d.universe, plan: d.plan })
      setError(null)
    } catch (e) {
      if (id === seq.current) setError(e instanceof Error ? e.message : 'No se pudo cargar')
    } finally {
      if (id === seq.current) { setLoading(false); setMore(false); setRefreshing(false) }
    }
  }, [q, sort])

  // Búsqueda con un pequeño retardo para no lanzar una petición por cada letra.
  useEffect(() => {
    const t = setTimeout(() => fetchPage(0, 'replace'), q ? 280 : 0)
    return () => clearTimeout(t)
  }, [fetchPage, q])

  const onEnd = () => {
    if (loading || more || !meta || items.length >= meta.total) return
    fetchPage(items.length, 'append')
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
      <FlatList
        data={loading ? [] : items}
        keyExtractor={i => i.t}
        renderItem={({ item }) => <Row it={item} />}
        ItemSeparatorComponent={() => <View style={{ height: space.sm }} />}
        contentContainerStyle={{ padding: space.lg, paddingBottom: space.xxl * 2 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        onEndReachedThreshold={0.6}
        onEndReached={onEnd}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => fetchPage(0, 'refresh')} tintColor={colors.accent} colors={[colors.accent]} progressBackgroundColor={colors.bgElev} />}
        ListHeaderComponent={
          <View style={{ gap: space.md, marginBottom: space.md }}>
            <View>
              <Txt v="title">Screener DGI</Txt>
              <Txt v="small">{meta ? `${meta.total} empresas${meta.isSample ? ` · muestra de ${meta.total} de ${meta.universe}` : ''}` : 'Cargando…'}</Txt>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 14, minHeight: 48 }}>
              <Ionicons name="search" size={18} color={colors.faint} />
              <TextInput
                value={q}
                onChangeText={setQ}
                placeholder="Buscar por nombre o ticker"
                placeholderTextColor={colors.faint}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
                style={{ flex: 1, color: colors.textStrong, fontFamily: font.medium, fontSize: 15, paddingVertical: 10 }}
              />
              {q ? <Pressable onPress={() => { Haptics.selectionAsync(); setQ('') }} hitSlop={10}><Ionicons name="close-circle" size={18} color={colors.faint} /></Pressable> : null}
            </View>
            <Segmented options={SORTS} value={sort} onChange={setSort} />
            {meta?.isSample ? (
              <Card style={{ backgroundColor: colors.accentBg, borderColor: 'transparent', paddingVertical: space.md }}>
                <Txt v="small" style={{ color: colors.text }}>
                  Plan gratuito: ves una muestra de {meta.total} empresas con todos sus datos. Con Premium desbloqueas las {meta.universe} del universo.
                </Txt>
              </Card>
            ) : null}
            {error && !items.length ? <ErrorState message={error} onRetry={() => fetchPage(0, 'replace')} /> : null}
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <View style={{ gap: space.sm }}>{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} h={82} r={16} />)}</View>
          ) : !error ? (
            <Card style={{ alignItems: 'center', paddingVertical: space.xl }}><Txt v="small">Sin resultados para “{q}”.</Txt></Card>
          ) : undefined
        }
        ListFooterComponent={more ? <ActivityIndicator color={colors.accent} style={{ marginVertical: space.lg }} /> : undefined}
      />
    </View>
  )
}
