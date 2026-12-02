import { Linking, View } from 'react-native'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import Constants from 'expo-constants'
import { Button, Card, Group, Pill, Row, Screen, SectionHeader, Txt } from '@/components/ui'
import { useAuth } from '@/hooks/auth'
import { useUpdates } from '@/hooks/updates'
import { currentVersionCode, currentVersionName, updatesSupported } from '@/lib/updates'
import { useState } from 'react'
import { colors, space } from '@/lib/theme'

const LINKS: { label: string; url: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { label: 'Guías de inversión en dividendos', url: 'https://www.everdiv.com/guias', icon: 'book-outline' },
  { label: 'Política de privacidad', url: 'https://www.everdiv.com/privacidad', icon: 'shield-checkmark-outline' },
  { label: 'Términos y descargo de responsabilidad', url: 'https://www.everdiv.com/terminos', icon: 'document-text-outline' },
  { label: 'Cookies', url: 'https://www.everdiv.com/cookies', icon: 'ellipse-outline' },
]

export default function MasScreen() {
  const { me, signOut } = useAuth()
  const { check, checking } = useUpdates()
  const [msg, setMsg] = useState<string | null>(null)
  const buscar = async () => {
    setMsg(null)
    const nueva = await check(true)
    if (!nueva) setMsg('Tienes la última versión.')
  }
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

        <SectionHeader title="Información" />
        <Group>
          {LINKS.map(l => (
            <Row key={l.url} onPress={() => Linking.openURL(l.url)}>
              <Ionicons name={l.icon} size={20} color={colors.muted} />
              <Txt v="body" style={{ flex: 1, color: colors.textStrong }}>{l.label}</Txt>
              <Ionicons name="chevron-forward" size={18} color={colors.faint} />
            </Row>
          ))}
        </Group>

        {updatesSupported ? (
          <>
            <SectionHeader title="Aplicación" />
            <Group>
              <Row onPress={checking ? undefined : buscar}>
                <Ionicons name="cloud-download-outline" size={20} color={colors.muted} />
                <View style={{ flex: 1 }}>
                  <Txt v="body" style={{ color: colors.textStrong }}>{checking ? 'Buscando…' : 'Buscar actualizaciones'}</Txt>
                  <Txt v="small" style={{ fontSize: 12.5 }}>{msg ?? `Versión ${currentVersionName() || '—'} (${currentVersionCode() || '—'})`}</Txt>
                </View>
                <Ionicons name="refresh" size={18} color={colors.faint} />
              </Row>
            </Group>
          </>
        ) : null}

        <Txt v="small" style={{ textAlign: 'center', marginTop: space.md }}>
          EverDiv {Constants.expoConfig?.version ?? ''} · La información es orientativa y no constituye asesoramiento financiero.
        </Txt>
      </View>
    </Screen>
  )
}
