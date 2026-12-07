import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

import { AppThemeProvider } from '@/shared/presentation/providers/app-theme-provider';
import { createDemoDependencies, DependenciesProvider } from '@/shared/presentation/providers/dependencies';

/**
 * Datos y casos de uso de la demo. Se construyen una vez por arranque de
 * la app (el seed restablece los datos en cada construcción, SPEC 11).
 */
const dependencies = createDemoDependencies();

/**
 * Proveedores globales de la app (SPEC 11):
 *
 * - `QueryClientProvider` con `networkMode: 'always'`: los orígenes locales
 *   (casos de uso con adaptadores en memoria) nunca deben pausarse por el
 *   estado de red del dispositivo.
 * - `DependenciesProvider`: casos de uso inyectados desde el borde.
 * - `AppThemeProvider`: tokens claros/oscuros.
 *
 * El `QueryClient` se crea en estado (patrón SSR de React Query) para no
 * compartir caché entre renderizados del servidor.
 */
export function AppProviders({ children }: { readonly children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            networkMode: 'always',
            // Datos demo instantáneos: sin refetch por foco y sin avalanche
            // de refetches tras la hidratación web.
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
      <DependenciesProvider value={dependencies}>
        <AppThemeProvider>{children}</AppThemeProvider>
      </DependenciesProvider>
    </QueryClientProvider>
  );
}
