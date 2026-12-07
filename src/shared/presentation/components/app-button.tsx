import { Pressable, Text, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import type { ReactNode } from 'react';

import {
  AppFonts,
  rgbaFromHex,
  type AppPaletteColors,
} from '@/shared/presentation/constants/theme';
import { useAppTheme } from '@/shared/presentation/providers/app-theme-provider';

export type AppButtonVariant = 'primary' | 'outline' | 'ghost' | 'danger' | 'dashed';

export interface AppButtonProps {
  /** Variante visual: `primary` (fondo text), `outline` (superficie con borde),
   * `ghost` (texto primary), `danger` (texto danger) y `dashed` (borde punteado). */
  readonly variant?: AppButtonVariant;
  /** Texto del botón. Ignorado si se pasan `children`. */
  readonly label?: string;
  /** Texto secundario bajo el título (tiles Cámara/Galería). */
  readonly sublabel?: string;
  /** Usa Bricolage Grotesque 600 para el título (tiles). */
  readonly displayLabel?: boolean;
  readonly onPress?: () => void;
  readonly disabled?: boolean;
  /** Alineación del contenido: los tiles de origen usan `'left'`. */
  readonly align?: 'center' | 'left';
  readonly style?: StyleProp<ViewStyle>;
  readonly children?: ReactNode;
}

interface ButtonLooks {
  readonly container: ViewStyle;
  readonly label: TextStyle;
  readonly sublabel: TextStyle;
}

function looksFor(
  variant: AppButtonVariant,
  colors: AppPaletteColors,
  displayLabel: boolean,
): ButtonLooks {
  const baseLabel: TextStyle = { fontSize: 16, fontFamily: AppFonts.sans500 };

  switch (variant) {
    case 'primary':
      return {
        container: {
          backgroundColor: colors.text,
          borderRadius: 16,
          height: 54,
          alignItems: 'center',
          justifyContent: 'center',
        },
        label: { ...baseLabel, color: colors.background },
        sublabel: {
          fontSize: 13,
          fontFamily: AppFonts.sans400,
          color: rgbaFromHex(colors.background, 0.8),
        },
      };
    case 'outline':
      return {
        container: {
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: rgbaFromHex(colors.text, 0.12),
          borderRadius: 16,
          height: 54,
          alignItems: 'center',
          justifyContent: 'center',
        },
        label: { ...baseLabel, color: colors.text },
        sublabel: {
          fontSize: 13,
          fontFamily: AppFonts.sans400,
          color: colors.textSecondary,
        },
      };
    case 'ghost':
      return {
        container: {
          backgroundColor: 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
          paddingVertical: 8,
        },
        label: { fontSize: 15, fontFamily: AppFonts.sans500, color: colors.primary },
        sublabel: {
          fontSize: 13,
          fontFamily: AppFonts.sans400,
          color: colors.textSecondary,
        },
      };
    case 'danger':
      return {
        container: {
          backgroundColor: 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
          paddingVertical: 8,
        },
        label: { fontSize: 14, fontFamily: AppFonts.sans400, color: colors.danger },
        sublabel: {
          fontSize: 13,
          fontFamily: AppFonts.sans400,
          color: colors.textSecondary,
        },
      };
    case 'dashed':
      return {
        container: {
          backgroundColor: 'transparent',
          borderWidth: 1,
          borderStyle: 'dashed',
          borderColor: colors.borderDashed,
          borderRadius: 12,
          height: 44,
          alignItems: 'center',
          justifyContent: 'center',
        },
        label: { fontSize: 14, fontFamily: AppFonts.sans500, color: colors.text },
        sublabel: {
          fontSize: 13,
          fontFamily: AppFonts.sans400,
          color: colors.textSecondary,
        },
      };
  }
}

export function AppButton({
  variant = 'primary',
  label,
  sublabel,
  displayLabel = false,
  onPress,
  disabled = false,
  align = 'center',
  style,
  children,
}: AppButtonProps) {
  const { colors } = useAppTheme();
  const looks = looksFor(variant, colors, displayLabel);

  const titleStyle: TextStyle = displayLabel
    ? { ...looks.label, fontSize: 19, fontFamily: AppFonts.display600 }
    : looks.label;

  const containerStyle: ViewStyle = align === 'left'
    ? {
        ...looks.container,
        height: undefined,
        alignItems: 'flex-start',
        justifyContent: 'center',
        paddingVertical: 22,
        paddingHorizontal: 18,
        borderRadius: 20,
      }
    : looks.container;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled || !onPress}
      onPress={onPress}
      style={({ pressed }) => [
        containerStyle,
        style,
        disabled ? stylesDisabled : null,
        pressed ? stylesPressed : null,
      ]}>
      {children ?? (
        <>
          <Text style={titleStyle}>{label}</Text>
          {sublabel ? <Text style={looks.sublabel}>{sublabel}</Text> : null}
        </>
      )}
    </Pressable>
  );
}

const stylesPressed: ViewStyle = { opacity: 0.85 };
const stylesDisabled: ViewStyle = { opacity: 0.4 };
