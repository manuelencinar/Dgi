import { useState } from 'react'
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Button, Txt } from '@/components/ui'
import { useAuth } from '@/hooks/auth'
import { colors, font, radius, space } from '@/lib/theme'

export default function LoginScreen() {
  const insets = useSafeAreaInsets()
  const { signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async () => {
    if (!email.trim() || !password) { setError('Escribe tu correo y tu contraseña'); return }
    setBusy(true); setError(null)
    const err = await signIn(email, password)
    setBusy(false)
    if (err) setError(err)
    else router.back()
  }

  const input = {
    backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md,
    paddingHorizontal: 16, minHeight: 52, color: colors.textStrong, fontFamily: font.medium, fontSize: 16,
  } as const

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: space.xl, paddingTop: insets.top + space.lg, paddingBottom: insets.bottom + space.xl, gap: space.lg, flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => router.back()} hitSlop={12} style={{ alignSelf: 'flex-end' }}>
          <Ionicons name="close" size={28} color={colors.muted} />
        </Pressable>
        <View style={{ gap: 6, marginTop: space.lg }}>
          <Txt v="big">Entrar</Txt>
          <Txt v="body" style={{ color: colors.muted }}>Accede a tu cartera, tu watchlist y tus alertas.</Txt>
        </View>
        <View style={{ gap: space.md, marginTop: space.md }}>
          <TextInput value={email} onChangeText={setEmail} placeholder="Correo electrónico" placeholderTextColor={colors.faint} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" style={input} />
          <TextInput value={password} onChangeText={setPassword} placeholder="Contraseña" placeholderTextColor={colors.faint} secureTextEntry autoCapitalize="none" autoComplete="password" textContentType="password" onSubmitEditing={submit} style={input} />
          {error ? <Txt v="small" style={{ color: colors.negative }}>{error}</Txt> : null}
          <Button label="Entrar" onPress={submit} loading={busy} />
        </View>
        <Pressable onPress={() => Linking.openURL('https://www.everdiv.com/register')} style={{ alignItems: 'center', paddingVertical: space.md }}>
          <Txt v="small">¿No tienes cuenta? <Txt v="small" style={{ color: colors.accent, fontFamily: font.bold }}>Regístrate gratis</Txt></Txt>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
