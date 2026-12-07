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
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { AnimatedSplashOverlay } from '@/shared/presentation/components/animated-icon';
import AppTabs from '@/shared/presentation/components/app-tabs';
import { AppProviders } from '@/shared/presentation/providers/app-providers';
import { AppFonts } from '@/shared/presentation/constants/theme';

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

export default function TabLayout() {
  const colorScheme = useColorScheme();
  const [fontsLoaded, fontError] = useFonts(FONT_MAP);

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  // Mantener el splash (y no renderizar la UI) hasta que las fuentes estén listas.
  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <AppProviders>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <AnimatedSplashOverlay />
        <AppTabs />
      </ThemeProvider>
    </AppProviders>
  );
}
