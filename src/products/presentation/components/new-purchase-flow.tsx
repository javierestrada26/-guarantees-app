import { Text, View } from 'react-native';

import { AppFonts } from '@/shared/presentation/constants/theme';
import { useAppTheme } from '@/shared/presentation/providers/app-theme-provider';

/**
 * Pantalla Nueva compra (SPEC 11).
 *
 * Versión estructural del Paso 7: el flujo completo (origen, cámara
 * simulada, galería simulada, lectura y formularios) llega en el Paso 12.
 */
export function NewPurchaseFlow() {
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
          fontSize: 28,
          lineHeight: 30,
          color: colors.text,
        }}>
        Nueva compra
      </Text>
    </View>
  );
}
