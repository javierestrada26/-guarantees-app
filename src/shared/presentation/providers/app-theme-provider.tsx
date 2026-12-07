import { createContext, useContext, type ReactNode } from 'react';

import {
  AppPalette,
  type AppPaletteColors,
  type AppThemeKind,
} from '@/shared/presentation/constants/theme';
import { useColorScheme } from '@/shared/presentation/hooks/use-color-scheme';

export interface AppThemeContextValue {
  /** Tema resuelto que se está aplicando. */
  readonly kind: AppThemeKind;
  /** Tokens del tema resuelto. */
  readonly colors: AppPaletteColors;
}

/**
 * Valor por defecto (tema claro) para que los componentes no crasheen si se
 * renderizan fuera del proveedor. En la app real `AppProviders` (Paso 6)
 * siempre monta `AppThemeProvider`.
 */
const AppThemeContext = createContext<AppThemeContextValue>({
  kind: 'light',
  colors: AppPalette.light,
});

/**
 * Proveedor del tema de la app.
 *
 * `kind` fija el tema explícito ('light' | 'dark'); si se omite, se usa el
 * esquema del sistema. El Paso 13 (Ajustes) conecta este `kind` con el tema
 * guardado en `Settings` para que cambiarlo reaccione en toda la app sin
 * recargar.
 */
export function AppThemeProvider({
  kind,
  children,
}: {
  readonly kind?: AppThemeKind;
  readonly children: ReactNode;
}) {
  const systemScheme = useColorScheme();
  const resolvedKind: AppThemeKind = kind ?? (systemScheme === 'dark' ? 'dark' : 'light');
  const value: AppThemeContextValue = {
    kind: resolvedKind,
    colors: AppPalette[resolvedKind],
  };

  return <AppThemeContext.Provider value={value}>{children}</AppThemeContext.Provider>;
}

/** Tokens del tema activo, para componentes de presentación. */
export function useAppTheme(): AppThemeContextValue {
  return useContext(AppThemeContext);
}
