import { View } from 'react-native'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Txt } from './ui'
import { colors, space } from '@/lib/theme'

// Pantallas que requieren cuenta (cartera, watchlist): invitación clara a entrar.
export function LoginGate({ title, text, icon }: { title: string; text: string; icon: keyof typeof Ionicons.glyphMap }) {
  return (
    <Card style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xxl }}>
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.accentBg, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={30} color={colors.accent} />
      </View>
      <Txt v="heading" style={{ textAlign: 'center' }}>{title}</Txt>
      <Txt v="small" style={{ textAlign: 'center', paddingHorizontal: space.md }}>{text}</Txt>
      <Button label="Entrar" onPress={() => router.push('/login')} style={{ alignSelf: 'stretch', marginTop: space.sm }} />
    </Card>
  )
}
