import { useEffect, useRef, type ReactNode } from 'react'
import {
  Animated, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View,
  type StyleProp, type TextStyle, type ViewStyle,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import * as Haptics from 'expo-haptics'
import { colors, font, radius, space } from '@/lib/theme'

// ── Texto ───────────────────────────────────────────────────────────────────────────────
type Variant = 'title' | 'heading' | 'body' | 'small' | 'label' | 'big'
const VARIANTS: Record<Variant, TextStyle> = {
  big: { fontFamily: font.black, fontSize: 34, color: colors.textStrong, letterSpacing: -0.5 },
  title: { fontFamily: font.black, fontSize: 26, color: colors.textStrong, letterSpacing: -0.3 },
  heading: { fontFamily: font.bold, fontSize: 17, color: colors.textStrong },
  body: { fontFamily: font.medium, fontSize: 15, color: colors.text, lineHeight: 22 },
  small: { fontFamily: font.medium, fontSize: 13, color: colors.muted, lineHeight: 18 },
  label: { fontFamily: font.bold, fontSize: 11.5, color: colors.faint, letterSpacing: 0.9, textTransform: 'uppercase' },
}

export function Txt({ v = 'body', style, ...rest }: { v?: Variant; style?: StyleProp<TextStyle>; children?: ReactNode; numberOfLines?: number }) {
  return <Text {...rest} style={[VARIANTS[v], style]} />
}

// ── Pantalla ─────────────────────────────────────────────────────────────────────────────
export function Screen({
  children, scroll = true, onRefresh, refreshing = false, padded = true, header,
}: {
  children: ReactNode; scroll?: boolean; onRefresh?: () => void; refreshing?: boolean; padded?: boolean; header?: ReactNode
}) {
  const insets = useSafeAreaInsets()
  const pad = padded ? space.lg : 0
  if (!scroll) {
    return <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>{header}{children}</View>
  }
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
      {header}
      <ScrollView
        contentContainerStyle={{ padding: pad, paddingBottom: space.xxl * 2 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} colors={[colors.accent]} progressBackgroundColor={colors.bgElev} /> : undefined}
      >
        {children}
      </ScrollView>
    </View>
  )
}

// ── Tarjeta / píldora / botón ────────────────────────────────────────────────────────────
export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const base: StyleProp<ViewStyle> = [styles.card, style]
  if (!onPress) return <View style={base}>{children}</View>
  return (
    <Pressable
      onPress={() => { Haptics.selectionAsync(); onPress() }}
      style={({ pressed }) => [base, pressed && { opacity: 0.82, transform: [{ scale: 0.99 }] }]}
    >
      {children}
    </Pressable>
  )
}

export function Pill({ label, color = colors.muted, bg = colors.surface2, style }: { label: string; color?: string; bg?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.pill, { backgroundColor: bg }, style]}>
      <Text style={{ fontFamily: font.bold, fontSize: 12, color }}>{label}</Text>
    </View>
  )
}

export function Button({ label, onPress, variant = 'primary', loading, disabled, style }: {
  label: string; onPress: () => void; variant?: 'primary' | 'ghost'; loading?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>
}) {
  const primary = variant === 'primary'
  return (
    <Pressable
      disabled={disabled || loading}
      onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onPress() }}
      style={({ pressed }) => [
        styles.button,
        primary ? { backgroundColor: colors.accent } : { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.borderStrong },
        (disabled || loading) && { opacity: 0.55 },
        pressed && { opacity: 0.85, transform: [{ scale: 0.985 }] },
        style,
      ]}
    >
      <Text style={{ fontFamily: font.bold, fontSize: 15.5, color: primary ? '#0b0f1a' : colors.textStrong }}>{loading ? 'Un momento…' : label}</Text>
    </Pressable>
  )
}

// ── Selector segmentado ──────────────────────────────────────────────────────────────────
export function Segmented<T extends string>({ options, value, onChange }: { options: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={styles.segment}>
      {options.map(o => {
        const on = o.id === value
        return (
          <Pressable key={o.id} onPress={() => { if (!on) { Haptics.selectionAsync(); onChange(o.id) } }} style={[styles.segItem, on && styles.segOn]}>
            <Text style={{ fontFamily: on ? font.bold : font.semibold, fontSize: 13.5, color: on ? colors.accent : colors.muted }}>{o.label}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

// ── Esqueleto de carga ───────────────────────────────────────────────────────────────────
export function Skeleton({ w = '100%', h = 14, r = 8, style }: { w?: number | `${number}%`; h?: number; r?: number; style?: StyleProp<ViewStyle> }) {
  const a = useRef(new Animated.Value(0.45)).current
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(a, { toValue: 1, duration: 750, useNativeDriver: true }),
      Animated.timing(a, { toValue: 0.45, duration: 750, useNativeDriver: true }),
    ]))
    loop.start()
    return () => loop.stop()
  }, [a])
  return <Animated.View style={[{ width: w, height: h, borderRadius: r, backgroundColor: colors.surface2, opacity: a }, style]} />
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Card style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xl }}>
      <Txt v="heading">No se pudo cargar</Txt>
      <Txt v="small" style={{ textAlign: 'center' }}>{message}</Txt>
      {onRetry ? <Button label="Reintentar" variant="ghost" onPress={onRetry} /> : null}
    </Card>
  )
}

export function Divider() {
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border }} />
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.lg, padding: space.lg },
  pill: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  button: { minHeight: 50, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xl },
  segment: { flexDirection: 'row', backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, padding: 3, gap: 2 },
  segItem: { flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm },
  segOn: { backgroundColor: colors.accentBg },
})
