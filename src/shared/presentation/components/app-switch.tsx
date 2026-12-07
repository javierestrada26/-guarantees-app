import { Pressable, View } from 'react-native';

import { useAppTheme } from '@/shared/presentation/providers/app-theme-provider';

export interface AppSwitchProps {
  readonly value: boolean;
  readonly onChange: (value: boolean) => void;
  /** Bloquea el toggle (recordatorios con fecha pasada): se dibuja apagado. */
  readonly disabled?: boolean;
}

/** Interruptor 46×28 del prototipo: track `primary` encendido, knob blanco. */
export function AppSwitch({ value, onChange, disabled = false }: AppSwitchProps) {
  const { colors } = useAppTheme();
  const on = value && !disabled;

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: on, disabled }}
      disabled={disabled}
      hitSlop={6}
      onPress={() => onChange(!value)}>
      <View
        style={{
          width: 46,
          height: 28,
          borderRadius: 999,
          backgroundColor: on ? colors.primary : colors.switchTrack,
        }}>
        <View
          style={{
            position: 'absolute',
            top: 3,
            left: on ? 21 : 3,
            width: 22,
            height: 22,
            borderRadius: 999,
            backgroundColor: '#FFFFFF',
            shadowColor: '#000000',
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.25,
            shadowRadius: 3,
            elevation: 3,
          }}
        />
      </View>
    </Pressable>
  );
}
