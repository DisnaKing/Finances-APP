import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { Text, type ColorValue } from 'react-native';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SettingsButton } from '@/src/components/SettingsButton';
import { useThemePreference } from '@/src/components/ThemePreference';
import { TAB_LABELS, type MainTab } from '@/src/lib/nav';
import { useAppTheme } from '@/src/theme';
import { font } from '@/src/typography';

type Icon = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

const ICONS: Record<MainTab, { idle: Icon; active: Icon }> = {
  index: { idle: 'home-outline', active: 'home' },
  mes: { idle: 'format-list-bulleted', active: 'format-list-bulleted' },
  patrimonio: { idle: 'wallet-outline', active: 'wallet' },
  deudas: { idle: 'credit-card-outline', active: 'credit-card' },
  totales: { idle: 'calendar-month-outline', active: 'calendar-month' },
};

const tab = (name: MainTab, activeBg: string, activeIcon: string) => {
  const title = TAB_LABELS[name];
  const icons = ICONS[name];
  return {
    title,
    tabBarAccessibilityLabel: title,
    tabBarIcon: ({ focused, color }: { focused: boolean; color: ColorValue; size: number }) => (
      <View
        style={{
          width: 64,
          height: 32,
          borderRadius: 14,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: focused ? activeBg : 'transparent',
        }}
      >
        <MaterialCommunityIcons
          name={focused ? icons.active : icons.idle}
          color={focused ? activeIcon : (color as string)}
          size={24}
        />
      </View>
    ),
  };
};

export default function TabsLayout() {
  const { colors } = useAppTheme();
  const { inter } = useThemePreference();
  const insets = useSafeAreaInsets();
  const t = (name: MainTab) => tab(name, colors.primary, colors.onPrimary);
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.onSurface,
        tabBarInactiveTintColor: colors.onSurfaceVariant,
        tabBarLabelPosition: 'below-icon',
        tabBarAllowFontScaling: true,
        tabBarStyle: {
          backgroundColor: colors.navBar,
          borderTopColor: colors.outlineVariant,
          borderTopWidth: 1,
          minHeight: 72 + insets.bottom,
          paddingBottom: insets.bottom + 8,
          paddingTop: 8,
        },
        tabBarItemStyle: { minHeight: 48, minWidth: 48 },
        tabBarLabel: ({ focused, color, children }) => (
          <Text
            allowFontScaling
            numberOfLines={2}
            style={{
              color,
              fontSize: 11,
              lineHeight: 14,
              marginTop: 4,
              textAlign: 'center',
              fontFamily: inter ? (focused ? font.bold : font.medium) : undefined,
              fontWeight: inter ? '400' : focused ? '700' : '500',
            }}
          >
            {children}
          </Text>
        ),
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.onBackground,
        headerTitleAllowFontScaling: true,
        headerRight: () => <SettingsButton />,
      }}
    >
      <Tabs.Screen name="index" options={t('index')} />
      <Tabs.Screen name="mes" options={t('mes')} />
      <Tabs.Screen name="patrimonio" options={t('patrimonio')} />
      <Tabs.Screen name="deudas" options={t('deudas')} />
      <Tabs.Screen name="totales" options={t('totales')} />
    </Tabs>
  );
}
