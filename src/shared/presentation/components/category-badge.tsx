import { Text, View } from 'react-native';

import { AppFonts } from '@/shared/presentation/constants/theme';
import { useAppTheme } from '@/shared/presentation/providers/app-theme-provider';

/** Cuadro 42×42 con el código de categoría (TEC, ELE, …) del prototipo. */
export function CategoryBadge({ code }: { readonly code: string }) {
  const { colors } = useAppTheme();

  return (
    <View
      style={{
        width: 42,
        height: 42,
        borderRadius: 12,
        backgroundColor: colors.selected,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Text style={{ fontFamily: AppFonts.mono500, fontSize: 11, color: colors.textStrong }}>
        {code}
      </Text>
    </View>
  );
}
