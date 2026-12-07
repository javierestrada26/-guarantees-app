import { TextInput, type TextInputProps } from 'react-native';

import { AppFonts } from '@/shared/presentation/constants/theme';
import { useAppTheme } from '@/shared/presentation/providers/app-theme-provider';

export type AppTextInputState = 'default' | 'error' | 'detected';

export interface AppTextInputProps extends TextInputProps {
  /**
   * - `default`: borde estándar del formulario.
   * - `error`: borde rojo de validación (`#B5432F`).
   * - `detected`: borde verde de campo rellenado por OCR.
   */
  readonly state?: AppTextInputState;
}

/** Campo de texto de 48px del prototipo (formulario de compra). */
export function AppTextInput({ state = 'default', style, ...rest }: AppTextInputProps) {
  const { colors } = useAppTheme();

  const borderColor =
    state === 'error'
      ? colors.inputError
      : state === 'detected'
        ? colors.success
        : colors.borderStrong;

  return (
    <TextInput
      placeholderTextColor={colors.textSecondary}
      style={[
        styles.input,
        { backgroundColor: colors.surface, borderColor, color: colors.text },
        style,
      ]}
      {...rest}
    />
  );
}

const styles = {
  input: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 13,
    fontSize: 16,
    fontFamily: AppFonts.sans400,
  },
} as const;
