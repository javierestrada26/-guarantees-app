import { View, type ViewProps } from 'react-native';

import { useAppTheme } from '@/shared/presentation/providers/app-theme-provider';

export interface AppCardProps extends ViewProps {
  /** Relleno interno; el prototipo usa 16 (métricas) y 18 (detalle). */
  readonly padding?: number;
  /** Radio de las esquinas; 18 es el valor del prototipo. */
  readonly radius?: number;
  /** Dibuja el borde fino del token `border`. Por defecto `true`. */
  readonly bordered?: boolean;
}

/** Tarjeta de superficie (`#FFFDF8`) con borde fino, estilo del prototipo. */
export function AppCard({
  padding = 16,
  radius = 18,
  bordered = true,
  style,
  children,
  ...rest
}: AppCardProps) {
  const { colors } = useAppTheme();

  return (
    <View
      style={[
        {
          backgroundColor: colors.surface,
          borderRadius: radius,
          ...(bordered
            ? { borderWidth: 1, borderColor: colors.border }
            : { borderWidth: 0, borderColor: 'transparent' }),
          padding,
        },
        style,
      ]}
      {...rest}>
      {children}
    </View>
  );
}
