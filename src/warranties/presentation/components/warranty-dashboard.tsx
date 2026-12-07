import { Text, View } from 'react-native';

import { AppFonts } from '@/shared/presentation/constants/theme';
import { useAppTheme } from '@/shared/presentation/providers/app-theme-provider';

/**
 * Pantalla Resumen (SPEC 11).
 *
 * Versión estructural del Paso 7: la implementación completa (dinero
 * protegido, barra de estados, métricas y próximos vencimientos) llega en
 * el Paso 8 sobre los datos del dashboard.
 */
export function WarrantyDashboard() {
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
        Tus garantías
      </Text>
    </View>
  );
}
