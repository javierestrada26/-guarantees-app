import Animated, { Keyframe } from 'react-native-reanimated';
import { Text } from 'react-native';

import { AppFonts } from '@/shared/presentation/constants/theme';
import { useAppTheme } from '@/shared/presentation/providers/app-theme-provider';

export interface AppToastProps {
  /** Mensaje visible; `null` oculta el toast. */
  readonly message: string | null;
}

/** Toast superior del prototipo: fondo `text`, texto `background`, 250 ms. */
export function AppToast({ message }: AppToastProps) {
  const { colors } = useAppTheme();

  if (!message) {
    return null;
  }

  // `toastIn` del prototipo: translateY(-12) + opacity 0 → 0/1.
  const toastIn = new Keyframe({
    0: {
      transform: [{ translateY: -12 }],
      opacity: 0,
    },
    100: {
      transform: [{ translateY: 0 }],
      opacity: 1,
    },
  });

  return (
    <Animated.View
      entering={toastIn.duration(250)}
      style={[
        {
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
        },
      ]}>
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
