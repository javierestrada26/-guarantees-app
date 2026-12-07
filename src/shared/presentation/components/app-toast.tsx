import { useEffect, useRef } from 'react';
import { Animated, Text } from 'react-native';

import { AppFonts } from '@/shared/presentation/constants/theme';
import { useAppTheme } from '@/shared/presentation/providers/app-theme-provider';

export interface AppToastProps {
  /** Mensaje visible; `null` oculta el toast. */
  readonly message: string | null;
}

/**
 * Toast superior del prototipo: fondo `text`, texto `background` y la
 * animación `toastIn` (baja 12 px y hace fade en 250 ms).
 *
 * Usa el `Animated` de React Native con driver JS para que la animación
 * sea idéntica en Android, iOS y web.
 */
export function AppToast({ message }: AppToastProps) {
  const { colors } = useAppTheme();
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (message === null) {
      return;
    }
    progress.setValue(0);
    Animated.timing(progress, {
      toValue: 1,
      duration: 250,
      useNativeDriver: false,
    }).start();
  }, [message, progress]);

  if (message === null) {
    return null;
  }

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-12, 0],
  });

  return (
    <Animated.View
      style={{
        position: 'absolute',
        top: 58,
        left: 20,
        right: 20,
        zIndex: 40,
        backgroundColor: colors.text,
        borderRadius: 14,
        paddingHorizontal: 15,
        paddingVertical: 13,
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.25,
        shadowRadius: 30,
        elevation: 10,
        opacity: progress,
        transform: [{ translateY }],
      }}>
      <Text
        style={{
          color: colors.background,
          fontSize: 14,
          fontFamily: AppFonts.sans400,
        }}>
        {message}
      </Text>
    </Animated.View>
  );
}
