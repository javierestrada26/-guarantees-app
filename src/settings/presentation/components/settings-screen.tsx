import { Text, View } from 'react-native';

import { AppFonts } from '@/shared/presentation/constants/theme';
import { useAppTheme } from '@/shared/presentation/providers/app-theme-provider';

/**
 * Pantalla Ajustes (SPEC 11).
 *
 * Versión estructural del Paso 7: la implementación completa (moneda,
 * tema, meses por defecto, avisos y acciones de datos) llega en el Paso 13.
 */
export function SettingsScreen() {
  const { colors } = useAppTheme();

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.background,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
      }}>
      <Text
        style={{
          fontFamily: AppFonts.display700,
          fontSize: 34,
          lineHeight: 36,
          color: colors.text,
        }}>
        Ajustes
      </Text>
    </View>
  );
}
