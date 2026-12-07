import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

import { useSettings } from '@/settings/presentation/hooks/use-settings';
import { AppThemeProvider } from '@/shared/presentation/providers/app-theme-provider';
import { AppDependenciesProvider } from '@/shared/presentation/providers/dependencies';

/**
 * Tema resuelto desde `Settings.theme` (SPEC 11): `light`/`dark`
 * explícitos cambian TODA la app sin recargar; `system` sigue al esquema
 * del dispositivo. Mientras cargan los ajustes se usa el esquema local.
 */
function AppThemeFromSettings({ children }: { readonly children: ReactNode }) {
  const settingsQuery = useSettings();
  const theme = settingsQuery.data?.theme;
  const kind = theme === 'light' || theme === 'dark' ? theme : undefined;

  return <AppThemeProvider kind={kind}>{children}</AppThemeProvider>;
}

/**
 * Proveedores globales de la app (SPEC 12):
 *
 * - `QueryClientProvider` con `networkMode: 'always'`: los orígenes locales
 *   (casos de uso sobre SQLite) nunca deben pausarse por el estado de red
 *   del dispositivo.
 * - `AppDependenciesProvider`: compone la aplicación real en el montaje
 *   (abre la base una sola vez, cierra al desmontar) y expone los casos
 *   de uso cuando está lista; avisa al borde con `onDependenciesReady`
 *   para que el splash se mantenga hasta entonces.
 * - Tema desde ajustes sobre los tokens claros/oscuros.
 *
 * El `QueryClient` se crea en estado (patrón SSR de React Query) para no
 * compartir caché entre renderizados del servidor.
 */
export function AppProviders({
  onDependenciesReady,
  children,
}: {
  readonly onDependenciesReady: () => void;
  readonly children: ReactNode;
}) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            networkMode: 'always',
            // Datos locales: sin refetch por foco; la invalidación por
            // mutaciones es la fuente de refresco.
            refetchOnWindowFocus: false,
            staleTime: 30_000,
          },
          mutations: {
            networkMode: 'always',
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <AppDependenciesProvider onReady={onDependenciesReady}>
        <AppThemeFromSettings>{children}</AppThemeFromSettings>
      </AppDependenciesProvider>
    </QueryClientProvider>
  );
}
