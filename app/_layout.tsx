import { Tabs, Link, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState, useEffect } from 'react';
import {
  Pressable,
  Text,
  View,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { useStore } from 'zustand';
import { monitorStore } from '../src/features/monitoring/useDashboardData';
import { theme as th } from '../src/theme/tokens';
import { Icon } from '../src/components/ui/Icon';
import { strings as t } from '../src/i18n';
const routes = [
  ['index', 'monitor'],
  ['camera', 'camera'],
  ['tests', 'tests'],
  ['reports', 'reports'],
  ['connection', 'connection'],
  ['logs', 'logs'],
] as const;

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 10000);
    return () => clearInterval(timer);
  }, []);
  return (
    <View style={{ alignItems: 'flex-end' }}>
      <View style={styles.row}>
        <Icon name="clock" size={15} color={th.colors.text} />
        <Text style={styles.link}>
          {now.toLocaleTimeString('tr-TR', {
            hour: '2-digit',
            minute: '2-digit',
          })}
        </Text>
      </View>
      <Text style={styles.small}>
        {now.toLocaleDateString('tr-TR', {
          day: 'numeric',
          month: 'long',
          weekday: 'short',
        })}
      </Text>
    </View>
  );
}

function DesktopHeader() {
  const path = usePathname();
  const connection = useStore(monitorStore, (s) => s.connection);
  const simulation = useStore(
    monitorStore,
    (s) => s.latestTelemetry?.source === 'simulation',
  );
  return (
    <SafeAreaView edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.brand}>{t.brand}</Text>
          <Text style={styles.small}>{t.product}</Text>
        </View>
        <View style={styles.nav}>
          {routes.map(([name, key]) => {
            const href = name === 'index' ? '/' : (`/${name}` as const);
            const active = path === href;
            const color = active ? th.colors.onAccent : th.colors.muted;
            return (
              <Link key={key} href={href} asChild>
                <Pressable
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={t.nav[key]}
                  style={{ ...styles.pill, ...(active ? styles.black : {}) }}
                >
                  <Icon name={key} size={16} color={color} />
                  <Text style={[styles.link, { color }]}>{t.nav[key]}</Text>
                </Pressable>
              </Link>
            );
          })}
        </View>
        <View
          style={[styles.row, { flex: 1, justifyContent: 'flex-end', gap: 16 }]}
        >
          <Clock />
          <Link href="/connection" asChild>
            <Pressable style={{ ...styles.pill, ...styles.black }}>
              <Icon name="connection" size={16} color={th.colors.onAccent} />
              <Text style={[styles.link, { color: th.colors.onAccent }]}>
                {simulation ? t.common.simulation : t.connection[connection]}
              </Text>
            </Pressable>
          </Link>
        </View>
      </View>
    </SafeAreaView>
  );
}
export default function RootLayout() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const wide = width >= th.layout.desktop;
  return (
    <View style={{ flex: 1, backgroundColor: th.colors.background }}>
      <StatusBar style="dark" />
      {wide && <DesktopHeader />}
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: th.colors.onAccent,
          tabBarInactiveTintColor: th.colors.muted,
          tabBarActiveBackgroundColor: th.colors.text,
          tabBarStyle: wide
            ? { display: 'none' }
            : {
                backgroundColor: th.colors.background,
                borderColor: th.colors.border,
                height: 62 + insets.bottom,
                paddingHorizontal: 3,
              },
          tabBarLabelPosition: 'below-icon',
          tabBarItemStyle: {
            borderRadius: 18,
            marginVertical: 3,
            overflow: 'hidden',
          },
          tabBarLabelStyle: {
            fontSize: width < 360 ? 9 : 10,
            fontWeight: '500',
          },
          sceneStyle: { backgroundColor: th.colors.background },
        }}
      >
        <Tabs.Screen name="settings" options={{ href: null }} />
        {routes.map(([name, key]) => (
          <Tabs.Screen
            key={name}
            name={name}
            options={{
              title: t.nav[key],
              tabBarAccessibilityLabel: t.nav[key],
              tabBarIcon: ({ color }) => (
                <Icon name={key} color={color} size={20} />
              ),
            }}
          />
        ))}
      </Tabs>
    </View>
  );
}
const styles = StyleSheet.create({
  header: {
    width: '100%',
    maxWidth: th.layout.maxWidth + 40,
    alignSelf: 'center',
    paddingHorizontal: 20,
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nav: {
    flexDirection: 'row',
    padding: 3,
    backgroundColor: th.colors.elevated,
    borderRadius: th.radius.pill,
  },
  pill: {
    borderRadius: th.radius.pill,
    paddingHorizontal: 13,
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  black: { backgroundColor: th.colors.text },
  brand: {
    fontSize: 17,
    fontWeight: '600',
    color: th.colors.text,
    letterSpacing: -0.4,
  },
  small: { fontSize: 11, color: th.colors.muted, marginTop: 2 },
  link: { fontSize: 13, color: th.colors.text, fontWeight: '500' },
});
