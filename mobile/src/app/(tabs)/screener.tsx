import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, Modal, Pressable, RefreshControl, ScrollView, Switch, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import * as Haptics from 'expo-haptics'
import { Card, ErrorState, Group, Row as GRow, ScoreBadge, Segmented, Skeleton, Txt } from '@/components/ui'
import { LogoAvatar } from '@/components/company'
import { api } from '@/lib/api'
import { colors, font, NUM, radius, space } from '@/lib/theme'
import { fmtEUR, fmtPct, fmtPrice } from '@/lib/format'

// ── Tipos (esquema de filtros enviado por el servidor: la misma lógica que la web) ──────────────
type Opt = { v: string | number; l: string }
type FilterDef = { key: string; label: string; type: 'chips' | 'toggle' | 'select'; options?: Opt[]; dependsOn?: string }
type FGroup = { id: string; title: string; filters: FilterDef[] }
type Filters = Record<string, string | number | boolean>
type Schema = {
  groups: FGroup[]; init: Filters
  modes: { m: 'calidad' | 'renta'; l: string; d: string }[]
  sorts: Record<'calidad' | 'renta', { k: string; l: string }[]>
  modeDefault: Record<'calidad' | 'renta', string>
}
type Item = {
  t: string; n: string; c: string; s: string; cur: string; px: number | null
  y: number | null; sc: number | null; mos: number | null; streak: number | null
  tier: 'rey' | 'aristocrata' | 'aspirante' | null; moat: string | null; safety: number | null
  dq: number | null; r1010: boolean; ero: boolean; buy: string | null; ny: number | null
  proj: { y1: number; cum10: number; payback: number | null } | null
}
type Resp = {
  items: Item[]; total: number; poolSize: number; isSample: boolean; universe: number; buyZoneCount: number
  active: { k: string; label: string }[]; schema?: Schema
}
type Mode = 'calidad' | 'renta'
const PAGE = 30

// ── Fila: la cifra destacada depende de la ordenación, igual que en la web ────────────────────────
function headline(it: Item, sort: string): { value: string; sub: string; color: string } {
  const mosCol = it.mos == null ? colors.faint : it.mos >= 0 ? colors.positive : colors.negative
  switch (sort) {
    case 'profit': return { value: it.proj ? fmtEUR(it.proj.cum10) : '—', sub: 'dividendos 10 a.', color: colors.positive }
    case 'cheap': return { value: it.mos != null ? fmtPct(it.mos, 0, true) : '—', sub: 'margen seguridad', color: mosCol }
    case 'dividend': return { value: it.dq != null ? it.dq.toFixed(1).replace('.', ',') : '—', sub: 'calidad dividendo', color: colors.positive }
    case 'renta':
    case 'netyield': return { value: it.ny != null ? fmtPct(it.ny, 1) : '—', sub: 'yield neto', color: colors.positive }
    case 'payback': return { value: it.proj?.payback ? `año ${it.proj.payback}` : '—', sub: 'recuperación', color: colors.accent }
    default: return { value: fmtPct(it.y, 2), sub: it.mos != null ? `MoS ${fmtPct(it.mos, 0, true)}` : fmtPrice(it.px, null), color: colors.positive }
  }
}

function ItemRow({ it, sort, rank }: { it: Item; sort: string; rank: number }) {
  const h = headline(it, sort)
  return (
    <GRow onPress={() => router.push({ pathname: '/empresa/[ticker]', params: { ticker: it.t } })} style={{ alignItems: 'stretch' }}>
      <View style={{ flex: 1, gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <Text style={[{ width: 18, fontFamily: font.bold, fontSize: 11.5, color: colors.faint, textAlign: 'right' }, NUM]}>{rank}</Text>
          <LogoAvatar ticker={it.t} name={it.n} size={38} />
          <View style={{ flex: 1, gap: 4 }}>
            <Txt v="heading" numberOfLines={1} style={{ fontSize: 15.5 }}>{it.n}</Txt>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Txt v="small" style={{ fontSize: 12.5 }}>{it.t}</Txt>
              {it.tier ? <Text style={{ fontSize: 13 }}>{it.tier === 'rey' ? '👑' : it.tier === 'aristocrata' ? '🏆' : '⭐'}</Text> : null}
              {it.moat === 'wide' ? <Text style={{ fontSize: 12 }}>🏰</Text> : it.moat === 'narrow' ? <Text style={{ fontSize: 12 }}>🧱</Text> : null}
              {it.r1010 ? <Text style={{ fontSize: 12 }}>⚡</Text> : null}
              {it.ero ? <Text style={{ fontSize: 12 }}>📉</Text> : null}
            </View>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 3 }}>
            <Text style={[{ fontFamily: font.bold, fontSize: 15.5, color: h.color }, NUM]}>{h.value}</Text>
            <Text style={[{ fontFamily: font.medium, fontSize: 11, color: colors.faint }, NUM]}>{h.sub}</Text>
          </View>
          <ScoreBadge score={it.sc} />
        </View>
        {it.buy ? (
          <View style={{ flexDirection: 'row', gap: 6, backgroundColor: colors.positiveBg, borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: 7 }}>
            <Text style={{ color: colors.positive, fontSize: 12 }}>●</Text>
            <Text style={{ flex: 1, fontFamily: font.medium, fontSize: 12.5, lineHeight: 17, color: colors.positive }}>
              <Text style={{ fontFamily: font.bold }}>Zona de compra: </Text>{it.buy}
            </Text>
          </View>
        ) : null}
      </View>
    </GRow>
  )
}

// ── Chips ────────────────────────────────────────────────────────────────────────────────────────
function Chip({ label, on, onPress, remove }: { label: string; on?: boolean; onPress: () => void; remove?: boolean }) {
  return (
    <Pressable
      onPress={() => { Haptics.selectionAsync(); onPress() }}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 13, minHeight: 36, borderRadius: radius.pill,
        backgroundColor: on ? colors.accentBg : colors.surface, borderWidth: 1, borderColor: on ? colors.accent : colors.border,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <Text style={{ fontFamily: on ? font.bold : font.semibold, fontSize: 13.5, color: on ? colors.accent : colors.muted }}>{label}</Text>
      {remove ? <Ionicons name="close" size={14} color={colors.accent} /> : null}
    </Pressable>
  )
}

// ── Panel de filtros (hoja inferior) ─────────────────────────────────────────────────────────────
function FilterSheet({ schema, value, onClose, onApply }: { schema: Schema; value: Filters; onClose: () => void; onApply: (f: Filters) => void }) {
  const insets = useSafeAreaInsets()
  const [draft, setDraft] = useState<Filters>(value)
  const set = (k: string, v: string | number | boolean) => setDraft(d => ({ ...d, [k]: v }))
  const changed = Object.keys(schema.init).filter(k => draft[k] !== schema.init[k]).length

  return (
    <Modal visible animationType="slide" transparent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <View style={{ maxHeight: '88%', backgroundColor: colors.bgElev, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderColor: colors.border }}>
          <View style={{ alignItems: 'center', paddingTop: 8 }}><View style={{ width: 38, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong }} /></View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.lg, paddingVertical: space.md }}>
            <Txt v="title" style={{ fontSize: 22 }}>Filtros</Txt>
            <Pressable onPress={() => setDraft(schema.init)} hitSlop={10}><Text style={{ fontFamily: font.bold, fontSize: 14, color: changed ? colors.accent : colors.faint }}>Restablecer</Text></Pressable>
          </View>
          <ScrollView contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: space.lg, gap: space.sm }} showsVerticalScrollIndicator={false}>
            {schema.groups.map(g => (
              <View key={g.id} style={{ gap: space.md, marginBottom: space.md }}>
                <Txt v="label" style={{ color: colors.accent }}>{g.title}</Txt>
                {g.filters.map(f => {
                  if (f.dependsOn && !draft[f.dependsOn]) return null
                  if (f.type === 'toggle') {
                    return (
                      <View key={f.key} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md }}>
                        <Txt v="body" style={{ flex: 1, color: colors.textStrong }}>{f.label}</Txt>
                        <Switch
                          value={!!draft[f.key]} onValueChange={v => { Haptics.selectionAsync(); set(f.key, v) }}
                          trackColor={{ false: colors.surface2, true: colors.accent }} thumbColor="#fff"
                        />
                      </View>
                    )
                  }
                  return (
                    <View key={f.key} style={{ gap: 8 }}>
                      <Txt v="small" style={{ color: colors.muted, fontFamily: font.semibold }}>{f.label}</Txt>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                        {(f.options ?? []).map(o => (
                          <Chip key={String(o.v)} label={o.l} on={draft[f.key] === o.v} onPress={() => set(f.key, o.v)} />
                        ))}
                      </View>
                    </View>
                  )
                })}
              </View>
            ))}
          </ScrollView>
          <View style={{ flexDirection: 'row', gap: space.md, padding: space.lg, paddingBottom: insets.bottom + space.lg, borderTopWidth: 1, borderTopColor: colors.border }}>
            <Pressable onPress={onClose} style={{ flex: 1, minHeight: 50, borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: font.bold, fontSize: 15.5, color: colors.textStrong }}>Cancelar</Text>
            </Pressable>
            <Pressable onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onApply(draft) }} style={{ flex: 2, minHeight: 50, borderRadius: radius.md, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: font.bold, fontSize: 15.5, color: '#0b0f1a' }}>Aplicar{changed ? ` (${changed})` : ''}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  )
}

// ── Pantalla ─────────────────────────────────────────────────────────────────────────────────────
export default function ScreenerScreen() {
  const insets = useSafeAreaInsets()
  const [schema, setSchema] = useState<Schema | null>(null)
  const [mode, setMode] = useState<Mode>('calidad')
  const [sort, setSort] = useState('score')
  const [q, setQ] = useState('')
  const [filters, setFilters] = useState<Filters | null>(null)
  const [sheet, setSheet] = useState(false)
  const [items, setItems] = useState<Item[]>([])
  const [meta, setMeta] = useState<Pick<Resp, 'total' | 'poolSize' | 'isSample' | 'universe' | 'buyZoneCount' | 'active'> | null>(null)
  const [loading, setLoading] = useState(true)
  const [more, setMore] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const seq = useRef(0)

  // Solo se envían los filtros que difieren del valor por defecto (URL corta).
  const diff = useMemo(() => {
    if (!schema || !filters) return {}
    const o: Filters = {}
    for (const k of Object.keys(filters)) if (filters[k] !== schema.init[k]) o[k] = filters[k]
    return o
  }, [schema, filters])

  const fetchPage = useCallback(async (offset: number, kind: 'replace' | 'append' | 'refresh') => {
    const id = ++seq.current
    if (kind === 'append') setMore(true); else if (kind === 'refresh') setRefreshing(true); else setLoading(true)
    try {
      const qs = [
        `mode=${mode}`, `sort=${sort}`, `limit=${PAGE}`, `offset=${offset}`,
        q.trim() ? `q=${encodeURIComponent(q.trim())}` : '',
        Object.keys(diff).length ? `f=${encodeURIComponent(JSON.stringify(diff))}` : '',
        !schema ? 'schema=1' : '',
      ].filter(Boolean).join('&')
      const d = await api<Resp>(`/api/mobile/v1/screener?${qs}`)
      if (id !== seq.current) return
      if (d.schema) { setSchema(d.schema); setFilters(prev => prev ?? d.schema!.init) }
      setItems(prev => (kind === 'append' ? [...prev, ...d.items] : d.items))
      setMeta({ total: d.total, poolSize: d.poolSize, isSample: d.isSample, universe: d.universe, buyZoneCount: d.buyZoneCount, active: d.active })
      setError(null)
    } catch (e) {
      if (id === seq.current) setError(e instanceof Error ? e.message : 'No se pudo cargar')
    } finally {
      if (id === seq.current) { setLoading(false); setMore(false); setRefreshing(false) }
    }
  }, [mode, sort, q, diff, schema])

  useEffect(() => {
    const t = setTimeout(() => fetchPage(0, 'replace'), q ? 300 : 0)
    return () => clearTimeout(t)
  }, [fetchPage, q])

  const switchMode = (m: Mode) => {
    setMode(m)
    setSort(schema?.modeDefault[m] ?? (m === 'renta' ? 'renta' : 'score'))
  }
  const removeFilter = (k: string) => schema && setFilters(f => (f ? { ...f, [k]: schema.init[k] } : f))
  const clearAll = () => { if (schema) setFilters(schema.init); setQ('') }
  const onEnd = () => { if (!loading && !more && meta && items.length < meta.total) fetchPage(items.length, 'append') }

  const sorts = schema?.sorts[mode] ?? []
  const activeCount = meta?.active.length ?? 0
  const modeInfo = schema?.modes.find(m => m.m === mode)

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
      <FlatList
        data={loading || !items.length ? [] : [items]}
        keyExtractor={() => 'list'}
        renderItem={({ item }) => <Group>{item.map((it, i) => <ItemRow key={it.t} it={it} sort={sort} rank={i + 1} />)}</Group>}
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
              <Txt v="small">
                {meta ? `${meta.total.toLocaleString('es-ES')} de ${meta.poolSize.toLocaleString('es-ES')} empresas` : 'Cargando…'}
              </Txt>
            </View>

            <Segmented
              options={[{ id: 'calidad', label: 'Calidad DGI' }, { id: 'renta', label: 'Renta DGI' }] as { id: Mode; label: string }[]}
              value={mode} onChange={switchMode}
            />
            {modeInfo ? <Txt v="small" style={{ marginTop: -4 }}>{modeInfo.d}</Txt> : null}

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 14, minHeight: 48 }}>
              <Ionicons name="search" size={18} color={colors.faint} />
              <TextInput
                value={q} onChangeText={setQ} placeholder="Buscar por nombre o ticker" placeholderTextColor={colors.faint}
                autoCapitalize="none" autoCorrect={false} returnKeyType="search"
                style={{ flex: 1, color: colors.textStrong, fontFamily: font.medium, fontSize: 15, paddingVertical: 10 }}
              />
              {q ? <Pressable onPress={() => { Haptics.selectionAsync(); setQ('') }} hitSlop={10}><Ionicons name="close-circle" size={18} color={colors.faint} /></Pressable> : null}
            </View>

            {/* Ordenación del modo activo */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ marginHorizontal: -space.lg }}>
              <View style={{ width: space.lg - 8 }} />
              {sorts.map(s => <Chip key={s.k} label={s.l} on={sort === s.k} onPress={() => setSort(s.k)} />)}
              <View style={{ width: space.lg }} />
            </ScrollView>

            {/* Filtros: botón + chips activos */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Pressable
                onPress={() => schema && setSheet(true)}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, minHeight: 40, borderRadius: radius.md, backgroundColor: activeCount ? colors.accentBg : colors.surface, borderWidth: 1, borderColor: activeCount ? colors.accent : colors.borderStrong, opacity: pressed ? 0.8 : 1 })}
              >
                <Ionicons name="options-outline" size={18} color={activeCount ? colors.accent : colors.textStrong} />
                <Text style={{ fontFamily: font.bold, fontSize: 14, color: activeCount ? colors.accent : colors.textStrong }}>Filtros{activeCount ? ` · ${activeCount}` : ''}</Text>
              </Pressable>
              {activeCount || q ? <Pressable onPress={clearAll} hitSlop={8}><Text style={{ fontFamily: font.semibold, fontSize: 13, color: colors.faint, textDecorationLine: 'underline' }}>Limpiar</Text></Pressable> : null}
            </View>
            {activeCount ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ marginHorizontal: -space.lg }}>
                <View style={{ width: space.lg - 8 }} />
                {meta!.active.map(a => <Chip key={a.k} label={a.label} on remove onPress={() => removeFilter(a.k)} />)}
                <View style={{ width: space.lg }} />
              </ScrollView>
            ) : null}

            {meta?.isSample ? (
              <Card style={{ backgroundColor: colors.accentBg, borderColor: 'transparent', paddingVertical: space.md, gap: 4 }}>
                <Txt v="small" style={{ color: colors.text }}>
                  Plan gratuito: todos los filtros sobre una muestra de {meta.poolSize} empresas. Con Premium se analizan las {meta.universe.toLocaleString('es-ES')} del universo.
                </Txt>
                {meta.buyZoneCount > 0 ? <Txt v="small" style={{ color: colors.positive }}>● {meta.buyZoneCount} en zona de compra con tus filtros</Txt> : null}
              </Card>
            ) : meta && meta.buyZoneCount > 0 ? (
              <Txt v="small" style={{ color: colors.positive }}>● {meta.buyZoneCount} en zona de compra con tus filtros</Txt>
            ) : null}

            {error && !items.length ? <ErrorState message={error} onRetry={() => fetchPage(0, 'replace')} /> : null}
          </View>
        }
        ListEmptyComponent={
          loading ? <Skeleton h={520} r={14} /> : !error ? (
            <Card style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xl }}>
              <Txt v="heading">Ninguna empresa cumple los filtros</Txt>
              <Pressable onPress={clearAll}><Text style={{ fontFamily: font.bold, fontSize: 14.5, color: colors.accent }}>Limpiar filtros</Text></Pressable>
            </Card>
          ) : undefined
        }
        ListFooterComponent={more ? <ActivityIndicator color={colors.accent} style={{ marginVertical: space.lg }} /> : undefined}
      />

      {sheet && schema && filters ? (
        <FilterSheet schema={schema} value={filters} onClose={() => setSheet(false)} onApply={f => { setFilters(f); setSheet(false) }} />
      ) : null}
    </View>
  )
}
