import { Linking, Pressable, View } from 'react-native'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import Constants from 'expo-constants'
import * as Haptics from 'expo-haptics'
import { Button, Card, Divider, Pill, Screen, Txt } from '@/components/ui'
import { useAuth } from '@/hooks/auth'
import { colors, space } from '@/lib/theme'

const LINKS: { label: string; url: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { label: 'Guías de inversión en dividendos', url: 'https://www.everdiv.com/guias', icon: 'book-outline' },
  { label: 'Política de privacidad', url: 'https://www.everdiv.com/privacidad', icon: 'shield-checkmark-outline' },
  { label: 'Términos y descargo de responsabilidad', url: 'https://www.everdiv.com/terminos', icon: 'document-text-outline' },
  { label: 'Cookies', url: 'https://www.everdiv.com/cookies', icon: 'ellipse-outline' },
]

export default function MasScreen() {
  const { me, signOut } = useAuth()
  return (
    <Screen>
      <View style={{ gap: space.md }}>
        <Txt v="title">Más</Txt>

        <Card style={{ gap: space.md }}>
          {me.authed ? (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.accentBg, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="person" size={24} color={colors.accent} />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Txt v="heading" numberOfLines={1}>{me.email}</Txt>
                  <Pill label={me.isPremium ? 'Premium' : 'Plan gratuito'} color={me.isPremium ? colors.warning : colors.muted} bg={me.isPremium ? colors.warningBg : colors.surface2} />
                </View>
              </View>
              <Button label="Cerrar sesión" variant="ghost" onPress={signOut} />
            </>
          ) : (
            <>
              <Txt v="heading">Tu cuenta</Txt>
              <Txt v="small">Entra para ver tu cartera, tu watchlist y desbloquear tu plan.</Txt>
              <Button label="Entrar" onPress={() => router.push('/login')} />
            </>
          )}
        </Card>

        <Card style={{ paddingVertical: space.xs }}>
          {LINKS.map((l, i) => (
            <View key={l.url}>
              {i > 0 ? <Divider /> : null}
              <Pressable
                onPress={() => { Haptics.selectionAsync(); Linking.openURL(l.url) }}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 14, opacity: pressed ? 0.6 : 1 })}
              >
                <Ionicons name={l.icon} size={20} color={colors.muted} />
                <Txt v="body" style={{ flex: 1, color: colors.textStrong }}>{l.label}</Txt>
                <Ionicons name="chevron-forward" size={18} color={colors.faint} />
              </Pressable>
            </View>
          ))}
        </Card>

        <Txt v="small" style={{ textAlign: 'center', marginTop: space.md }}>
          EverDiv {Constants.expoConfig?.version ?? ''} · La información es orientativa y no constituye asesoramiento financiero.
        </Txt>
      </View>
    </Screen>
  )
}
