import { useEffect, useRef } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';

import { useAppTheme } from '@/shared/presentation/providers/app-theme-provider';

export interface AppSkeletonProps {
  /** Tamaño y forma del bloque (width/height/borderRadius). */
  readonly style?: StyleProp<ViewStyle>;
}

/**
 * Bloque de carga con pulso suave (0.45 → 1). Mantiene el layout: recibe el
 * tamaño exacto del contenido que sustituye.
 */
export function AppSkeleton({ style }: AppSkeletonProps) {
  const { colors } = useAppTheme();
  const pulse = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: false }),
        Animated.timing(pulse, { toValue: 0.45, duration: 700, useNativeDriver: false }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [pulse]);

  return (
    <Animated.View
      style={[
        {
          backgroundColor: colors.selected,
          borderRadius: 8,
          opacity: pulse,
        },
        style,
      ]}
    />
  );
}
