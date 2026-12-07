import { Text, View } from 'react-native';

import { AppFonts } from '@/shared/presentation/constants/theme';
import { useAppTheme } from '@/shared/presentation/providers/app-theme-provider';

/**
 * Pantalla Detalle de compra (SPEC 11).
 *
 * Versión estructural del Paso 7: la implementación completa (línea de
 * tiempo, segmentos de cobertura, recibo, avisos y acciones) llega en el
 * Paso 10.
 */
export function PurchaseDetails({ productId }: { readonly productId: string }) {
  const { colors } = useAppTheme();

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.background,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        gap: 8,
      }}>
      <Text
        style={{
          fontFamily: AppFonts.display700,
          fontSize: 34,
          lineHeight: 36,
          color: colors.text,
        }}>
        Detalle
      </Text>
      <Text style={{ fontFamily: AppFonts.mono400, fontSize: 13, color: colors.textSecondary }}>
        {productId}
      </Text>
    </View>
  );
}
