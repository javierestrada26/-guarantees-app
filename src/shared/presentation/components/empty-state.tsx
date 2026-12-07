import { Text, View, type StyleProp, type ViewStyle } from 'react-native';

import {
  AppFonts,
  rgbaFromHex,
} from '@/shared/presentation/constants/theme';
import { useAppTheme } from '@/shared/presentation/providers/app-theme-provider';

export interface EmptyStateProps {
  readonly message: string;
  readonly style?: StyleProp<ViewStyle>;
}

/**
 * Estado vacío del prototipo: caja con borde punteado, texto `textSecondary`
 * centrado (p. ej. "Ninguna compra coincide con estos filtros.").
 */
export function EmptyState({ message, style }: EmptyStateProps) {
  const { colors } = useAppTheme();

  return (
    <View
      style={[
        {
          borderWidth: 1,
          borderStyle: 'dashed',
          borderColor: rgbaFromHex(colors.text, 0.2),
          borderRadius: 16,
          paddingVertical: 36,
          paddingHorizontal: 20,
          alignItems: 'center',
        },
        style,
      ]}>
      <Text
        style={{
          color: colors.textSecondary,
          fontSize: 14,
          textAlign: 'center',
          fontFamily: AppFonts.sans400,
        }}>
        {message}
      </Text>
    </View>
  );
}
