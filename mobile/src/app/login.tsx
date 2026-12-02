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
  const { signIn, signInWithGoogle } = useAuth()
  const [gBusy, setGBusy] = useState(false)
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

  const google = async () => {
    setGBusy(true); setError(null)
    const err = await signInWithGoogle()
    setGBusy(false)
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
          <Pressable
            onPress={google}
            disabled={gBusy}
            style={({ pressed }) => ({ minHeight: 52, borderRadius: radius.md, backgroundColor: '#ffffff', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, opacity: gBusy ? 0.6 : pressed ? 0.85 : 1 })}
          >
            <Ionicons name="logo-google" size={20} color="#1f2937" />
            <Txt v="body" style={{ color: '#1f2937', fontFamily: font.bold, fontSize: 15.5 }}>{gBusy ? 'Abriendo Google…' : 'Continuar con Google'}</Txt>
          </Pressable>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 2 }}>
            <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} /><Txt v="small">o con tu correo</Txt><View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
          </View>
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
