import '@/shared/presentation/global.css';

// ─────────────────────────────────────────────────────────────────────────────
// Paleta del prototipo (SPEC 11).
//
// `light` y `dark` contienen la tabla obligatoria de la spec. Los tokens
// `switchTrack`, `borderFaint`, `borderStrong`, `borderDashed` e `inputError`
// extienden esa tabla con valores literales tomados del prototipo.
// ─────────────────────────────────────────────────────────────────────────────
export const AppPalette: Record<
  'light' | 'dark',
  {
    background: string;
    surface: string;
    selected: string;
    text: string;
    textSecondary: string;
    textStrong: string;
    border: string;
    borderFaint: string;
    borderStrong: string;
    borderDashed: string;
    primary: string;
    primarySoft: string;
    success: string;
    warning: string;
    warningText: string;
    warningSoft: string;
    danger: string;
    dangerSoft: string;
    dangerBar: string;
    switchTrack: string;
    inputError: string;
  }
> = {
  light: {
    background: '#F4F1EA',
    surface: '#FFFDF8',
    selected: '#E9E4D9',
    text: '#1B1A17',
    textSecondary: '#6E6A60',
    textStrong: '#4A473F',
    border: 'rgba(27, 26, 23, 0.08)',
    borderFaint: 'rgba(27, 26, 23, 0.06)',
    borderStrong: 'rgba(27, 26, 23, 0.15)',
    borderDashed: 'rgba(27, 26, 23, 0.3)',
    primary: '#22694C',
    primarySoft: '#DCEBDF',
    success: '#7FBF9B',
    warning: '#E7A93F',
    warningText: '#8A5208',
    warningSoft: '#F6E5C4',
    danger: '#9A3523',
    dangerSoft: '#F2DAD3',
    dangerBar: '#D9735E',
    switchTrack: '#D6D0C3',
    inputError: '#B5432F',
  },
  dark: {
    background: '#171512',
    surface: '#24211C',
    selected: '#34302A',
    text: '#F4F1EA',
    textSecondary: '#B9B3A5',
    textStrong: '#D8D2C4',
    border: 'rgba(244, 241, 234, 0.08)',
    borderFaint: 'rgba(244, 241, 234, 0.06)',
    borderStrong: 'rgba(244, 241, 234, 0.15)',
    borderDashed: 'rgba(244, 241, 234, 0.3)',
    primary: '#7FBF9B',
    primarySoft: '#243A2E',
    success: '#7FBF9B',
    warning: '#E7A93F',
    warningText: '#F6E5C4',
    warningSoft: '#3A2F1D',
    danger: '#D9735E',
    dangerSoft: '#3A241F',
    dangerBar: '#D9735E',
    switchTrack: '#34302A',
    inputError: '#D9735E',
  },
};
export type AppThemeKind = keyof typeof AppPalette;
export type AppPaletteColors = (typeof AppPalette)['light'];
/**
 * Familias tipográficas del prototipo. Cada peso es una familia distinta
 * porque RN no selecciona pesos dentro de una familia personalizada.
 * Los nombres coinciden exactamente con los registrados en `src/app/_layout.tsx`.
 */
export const AppFonts = {
  display500: 'BricolageGrotesque_500Medium',
  display600: 'BricolageGrotesque_600SemiBold',
  display700: 'BricolageGrotesque_700Bold',
  sans400: 'Geist_400Regular',
  sans500: 'Geist_500Medium',
  sans600: 'Geist_600SemiBold',
  mono400: 'GeistMono_400Regular',
  mono500: 'GeistMono_500Medium',
} as const;
export type AppFontFamily = (typeof AppFonts)[keyof typeof AppFonts];
/** Estados derivados de garantía (espejo del tipo de dominio `WarrantyStatus`). */
export type WarrantyStatusKind = 'active' | 'expiring' | 'expired';
export const WarrantyStatusLabels: Record<WarrantyStatusKind, string> = {
  active: 'Vigente',
  expiring: 'Por vencer',
  expired: 'Vencida',
};
/**
 * Colores del chip de estado por tema: derivados de los tokens
 * `primary/primarySoft`, `warningText/warningSoft` y `danger/dangerSoft`.
 */
export function statusChipColors(colors: AppPaletteColors): Record<
  WarrantyStatusKind,
  { fg: string; bg: string }
> {
  return {
    active: { fg: colors.primary, bg: colors.primarySoft },
    expiring: { fg: colors.warningText, bg: colors.warningSoft },
    expired: { fg: colors.danger, bg: colors.dangerSoft },
  };
}
/** `#RRGGBB` + alfa → `rgba(r, g, b, a)`, para bordes derivados del texto. */
export function rgbaFromHex(hex: string, alpha: number): string {
  const value = hex.replace('#', '');
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
