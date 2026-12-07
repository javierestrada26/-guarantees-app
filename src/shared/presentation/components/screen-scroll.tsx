import { ScrollView, type ScrollViewProps } from 'react-native';

import { useAppTheme } from '@/shared/presentation/providers/app-theme-provider';

/**
 * Contenedor de scroll de las pantallas con pestaña (SPEC 11): replica el
 * scroll absoluto del prototipo con 60px superiores y 120px inferiores de
 * despeje para la barra flotante.
 */
export function ScreenScroll({
  children,
  contentContainerStyle,
  ...rest
}: ScrollViewProps) {
  const { colors } = useAppTheme();

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={[{ paddingTop: 60, paddingBottom: 120 }, contentContainerStyle]}
      {...rest}>
      {children}
    </ScrollView>
  );
}
