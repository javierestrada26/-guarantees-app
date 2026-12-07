import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppFonts } from '@/shared/presentation/constants/theme';
import { useAppTheme } from '@/shared/presentation/providers/app-theme-provider';

export interface AppSegmentedOption<T> {
  readonly label: string;
  readonly value: T;
}

export interface AppSegmentedControlProps<T> {
  readonly options: readonly AppSegmentedOption<T>[];
  readonly value: T;
  readonly onChange: (value: T) => void;
  /** Usa Geist Mono (chips de meses); por defecto Geist. */
  readonly mono?: boolean;
  /** Radio del contenedor: 12 (Compras/Ajustes) o 10 (Ajustes). */
  readonly radius?: number;
  readonly style?: StyleProp<ViewStyle>;
}

/**
 * Control segmentado del prototipo: fondo `selected`, opción activa sobre
 * `surface` con sombra suave y texto `text`, inactivas transparentes con
 * texto `textStrong`.
 */
export function AppSegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  mono = false,
  radius = 12,
  style,
}: AppSegmentedControlProps<T>) {
  const { colors } = useAppTheme();

  return (
    <View
      style={[
        {
          backgroundColor: colors.selected,
          borderRadius: radius,
          padding: 3,
          flexDirection: 'row',
          gap: 2,
        },
        style,
      ]}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={String(option.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => [
              {
                flex: 1,
                borderRadius: radius - 3,
                paddingVertical: 8,
                alignItems: 'center',
                justifyContent: 'center',
                ...(active
                  ? {
                      backgroundColor: colors.surface,
                      shadowColor: colors.text,
                      shadowOffset: { width: 0, height: 1 },
                      shadowOpacity: 0.15,
                      shadowRadius: 3,
                      elevation: 2,
                    }
                  : null),
                ...(pressed ? { opacity: 0.85 } : null),
              },
            ]}>
            <Text
              style={{
                fontSize: 13,
                fontFamily: mono ? AppFonts.mono500 : AppFonts.sans500,
                color: active ? colors.text : colors.textStrong,
                textAlign: 'center',
              }}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
