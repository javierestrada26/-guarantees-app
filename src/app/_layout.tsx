import {
  BricolageGrotesque_500Medium,
  BricolageGrotesque_600SemiBold,
  BricolageGrotesque_700Bold,
} from '@expo-google-fonts/bricolage-grotesque';
import {
  Geist_400Regular,
  Geist_500Medium,
  Geist_600SemiBold,
} from '@expo-google-fonts/geist';
import {
  GeistMono_400Regular,
  GeistMono_500Medium,
} from '@expo-google-fonts/geist-mono';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router/js-stack';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';

import { AppToast } from '@/shared/presentation/components/app-toast';
import { AppProviders } from '@/shared/presentation/providers/app-providers';
import { AppFonts } from '@/shared/presentation/constants/theme';
import { useAppUiStore } from '@/shared/presentation/stores/app-ui.store';

SplashScreen.preventAutoHideAsync();

const FONT_MAP = {
  [AppFonts.display500]: BricolageGrotesque_500Medium,
  [AppFonts.display600]: BricolageGrotesque_600SemiBold,
  [AppFonts.display700]: BricolageGrotesque_700Bold,
  [AppFonts.sans400]: Geist_400Regular,
  [AppFonts.sans500]: Geist_500Medium,
  [AppFonts.sans600]: Geist_600SemiBold,
  [AppFonts.mono400]: GeistMono_400Regular,
  [AppFonts.mono500]: GeistMono_500Medium,
} as const;

/**
 * Layout raíz (SPEC 12): retiene el splash hasta que las fuentes Y la
 * composición de la aplicación (base SQLite incluida) están listas,
 * monta los proveedores y aloja todas las rutas en un `Stack` sin
 * cabeceras. Las pantallas con pestañas viven en el grupo `(tabs)/`; el
 * Detalle y Nueva compra se apilan encima como pantallas completas.
 */
export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(FONT_MAP);
  const [dependenciesReady, setDependenciesReady] = useState(false);
  const toast = useAppUiStore((state) => state.toast);

  const appReady = (fontsLoaded || fontError) && dependenciesReady;

  useEffect(() => {
    if (appReady) {
      SplashScreen.hideAsync();
    }
  }, [appReady]);

  // Mantener el splash (y no renderizar la UI) hasta que las fuentes
  // estén listas; la composición continúa en paralelo dentro de los
  // proveedores, que no renderizan nada hasta terminar.
  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <AppProviders onDependenciesReady={() => setDependenciesReady(true)}>
      <Stack screenOptions={{ headerShown: false }}>
        {/* Pantallas del sistema de archivos. */}
      </Stack>
      <AppToast message={toast} />
    </AppProviders>
  );
}
