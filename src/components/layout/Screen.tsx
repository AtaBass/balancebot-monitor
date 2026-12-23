import { Link } from 'expo-router';
import {
  ScrollView,
  Text,
  View,
  useWindowDimensions,
  Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { theme as th } from '../../theme/tokens';
import { Badge, ui } from '../ui/Primitives';
import { strings as t } from '../../i18n';
import { useStore } from 'zustand';
import { monitorStore } from '../../features/monitoring/useDashboardData';

export function Screen({
  title,
  scrollRef,
  children,
}: {
  title: string;
  scrollRef?: React.Ref<React.ComponentRef<typeof ScrollView>>;
  children: React.ReactNode;
}) {
  const { width } = useWindowDimensions();
  const desktop = width >= th.layout.desktop;
  const dashboard = title === t.nav.monitor;
  const simulation = useStore(
    monitorStore,
    (s) => s.latestTelemetry?.source === 'simulation',
  );
  const connection = useStore(monitorStore, (s) => s.connection);
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: th.colors.background }}
      edges={desktop ? ['left', 'right', 'bottom'] : ['top', 'left', 'right']}
    >
      <ScrollView
        ref={scrollRef}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: width < 600 ? 12 : 20,
          paddingTop: desktop ? 0 : 14,
          paddingBottom: 24,
        }}
      >
        <View
          style={{
            width: '100%',
            alignSelf: 'center',
            maxWidth: th.layout.maxWidth,
            gap: th.spacing.md,
          }}
        >
          {(!desktop || !dashboard) && (
            <View style={ui.between}>
              <View style={{ flex: 1, gap: 2 }}>
                {!desktop && <Text style={ui.label}>{t.brand}</Text>}
                <Text
                  accessibilityRole="header"
                  style={{
                    color: th.colors.text,
                    fontSize: th.typography.title,
                    fontWeight: '600',
                    letterSpacing: -0.6,
                  }}
                >
                  {title}
                </Text>
              </View>
              {dashboard ? (
                <Link href="/connection" asChild>
                  <Pressable
                    style={{ minHeight: 44, justifyContent: 'center' }}
                  >
                    <Badge
                      label={
                        simulation
                          ? t.common.simulation
                          : t.connection[connection]
                      }
                      muted={!simulation && connection !== 'connected'}
                    />
                  </Pressable>
                </Link>
              ) : (
                !desktop && simulation && <Badge label={t.common.simulation} />
              )}
            </View>
          )}
          {children}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
