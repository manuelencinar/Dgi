import { Tabs } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import * as Haptics from 'expo-haptics'
import { colors, font } from '@/lib/theme'

type IconName = keyof typeof Ionicons.glyphMap
const TABS: { name: string; title: string; icon: IconName; iconOn: IconName }[] = [
  { name: 'index', title: 'Mercados', icon: 'stats-chart-outline', iconOn: 'stats-chart' },
  { name: 'screener', title: 'Screener', icon: 'search-outline', iconOn: 'search' },
  { name: 'cartera', title: 'Cartera', icon: 'briefcase-outline', iconOn: 'briefcase' },
  { name: 'watchlist', title: 'Watchlist', icon: 'eye-outline', iconOn: 'eye' },
  { name: 'mas', title: 'Más', icon: 'ellipsis-horizontal-circle-outline', iconOn: 'ellipsis-horizontal-circle' },
]

export default function TabsLayout() {
  const insets = useSafeAreaInsets()
  return (
    <Tabs
      screenListeners={{ tabPress: () => { Haptics.selectionAsync() } }}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.faint,
        tabBarLabelStyle: { fontFamily: font.semibold, fontSize: 11, marginTop: 2 },
        tabBarStyle: {
          backgroundColor: colors.bgElev,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 62 + insets.bottom,
          paddingTop: 8,
          paddingBottom: insets.bottom + 6,
        },
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      {TABS.map(t => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            tabBarIcon: ({ focused, color }) => <Ionicons name={focused ? t.iconOn : t.icon} size={23} color={String(color)} />,
          }}
        />
      ))}
    </Tabs>
  )
}
