import { useEffect } from 'react'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import * as SplashScreen from 'expo-splash-screen'
import * as WebBrowser from 'expo-web-browser'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import {
  useFonts, Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold, Figtree_700Bold, Figtree_800ExtraBold,
} from '@expo-google-fonts/figtree'
import { AuthProvider, useAuth } from '@/hooks/auth'
import { UpdatesProvider } from '@/hooks/updates'
import { colors } from '@/lib/theme'

SplashScreen.preventAutoHideAsync().catch(() => {})
WebBrowser.maybeCompleteAuthSession()

function Root() {
  const { ready } = useAuth()
  const [fontsLoaded] = useFonts({ Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold, Figtree_700Bold, Figtree_800ExtraBold })
  useEffect(() => {
    if (ready && fontsLoaded) SplashScreen.hideAsync().catch(() => {})
  }, [ready, fontsLoaded])
  if (!ready || !fontsLoaded) return null
  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'slide_from_right' }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="empresa/[ticker]" />
        <Stack.Screen name="login" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      </Stack>
    </>
  )
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <UpdatesProvider>
          <Root />
        </UpdatesProvider>
      </AuthProvider>
    </SafeAreaProvider>
  )
}
