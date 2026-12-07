import { Link, usePathname } from 'expo-router';
import { TabList, TabSlot, Tabs, TabTrigger, useTabTrigger } from 'expo-router/ui';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  AppFonts,
  rgbaFromHex,
} from '@/shared/presentation/constants/theme';
import { useAppTheme } from '@/shared/presentation/providers/app-theme-provider';

/** Rutas de pestaña (SPEC 11): `/`, `/purchases` y `/settings`. */
interface TabDefinition {
  readonly name: 'index' | 'purchases' | 'settings';
  readonly href: '/' | '/purchases' | '/settings';
  readonly label: string;
  readonly glyph: string;
}

const TABS: readonly TabDefinition[] = [
  { name: 'index', href: '/', label: 'Resumen', glyph: '◐' },
  { name: 'purchases', href: '/purchases', label: 'Compras', glyph: '≡' },
  { name: 'settings', href: '/settings', label: 'Ajustes', glyph: '⚙' },
];

/** Botón de pestaña: glifo mono de 15 px + etiqueta de 11 px. */
function TabButton({ tab }: { readonly tab: TabDefinition }) {
  const { colors } = useAppTheme();
  const { triggerProps } = useTabTrigger({ name: tab.name });
  const focused = triggerProps.isFocused;

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={tab.label}
      accessibilityState={{ selected: focused }}
      onPress={triggerProps.onPress}
      style={({ pressed }) => [
        styles.tab,
        { backgroundColor: focused ? colors.text : 'transparent' },
        pressed ? { opacity: 0.85 } : null,
      ]}>
      <Text
        style={[
          styles.tabGlyph,
          { color: focused ? colors.background : colors.textStrong },
        ]}>
        {tab.glyph}
      </Text>
      <Text
        style={[
          styles.tabLabel,
          { color: focused ? colors.background : colors.textStrong },
        ]}>
        {tab.label}
      </Text>
    </Pressable>
  );
}

/**
 * Barra flotante del prototipo: píldora translúcida con las tres pestañas y
 * un botón `+` independiente de 60×60 que abre Nueva compra.
 *
 * Solo se muestra en las rutas de pestaña: el Detalle y el flujo de Nueva
 * compra son pantallas completas (igual que el prototipo oculta la barra
 * fuera del «home» de cada pestaña).
 */
function FloatingTabBar() {
  const { colors } = useAppTheme();
  const pathname = usePathname();
  const visible = TABS.some((tab) => tab.href === pathname);

  if (!visible) {
    return null;
  }

  return (
    <View pointerEvents="box-none" style={styles.bar}>
      <View
        style={[
          styles.pill,
          {
            backgroundColor: rgbaFromHex(colors.surface, 0.88),
            borderColor: colors.border,
            shadowColor: colors.text,
          },
        ]}>
        {TABS.map((tab) => (
          <TabButton key={tab.name} tab={tab} />
        ))}
      </View>
      <Link href="/purchases/new" asChild accessibilityLabel="Nueva compra">
        <Pressable
          style={({ pressed }) => [
            styles.fab,
            { backgroundColor: colors.text, shadowColor: colors.text },
            pressed ? { opacity: 0.85 } : null,
          ]}>
          <Text style={[styles.fabIcon, { color: colors.background }]}>+</Text>
        </Pressable>
      </Link>
    </View>
  );
}

/**
 * Navegación de pestañas compartida entre plataformas (SPEC 11), basada en
 * los `Tabs` headless de `expo-router/ui`:
 *
 * - `TabSlot` renderiza la ruta activa.
 * - `TabList` oculta registra las rutas de pestaña.
 * - `FloatingTabBar` es la barra visible, con el estilo del prototipo.
 */
export default function AppTabs() {
  return (
    <Tabs>
      <TabSlot />
      <FloatingTabBar />
      {/* Registro de rutas de pestaña; la barra visible es la personalizada. */}
      <TabList style={styles.hidden}>
        <TabTrigger name="index" href="/" />
        <TabTrigger name="purchases" href="/purchases" />
        <TabTrigger name="settings" href="/settings" />
      </TabList>
    </Tabs>
  );
}

const styles = StyleSheet.create({
  hidden: {
    display: 'none',
  },
  bar: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 30,
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    zIndex: 5,
  },
  pill: {
    flex: 1,
    flexDirection: 'row',
    borderRadius: 999,
    borderWidth: 1,
    padding: 5,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 24,
    elevation: 8,
  },
  tab: {
    flex: 1,
    height: 50,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  tabGlyph: {
    fontFamily: AppFonts.mono500,
    fontSize: 15,
    lineHeight: 15,
  },
  tabLabel: {
    fontFamily: AppFonts.sans500,
    fontSize: 11,
  },
  fab: {
    width: 60,
    height: 60,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 24,
    elevation: 12,
  },
  fabIcon: {
    fontFamily: AppFonts.sans400,
    fontSize: 30,
    fontWeight: '300',
    lineHeight: 32,
  },
});
