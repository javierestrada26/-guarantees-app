import { Text, View } from 'react-native';

import {
  AppFonts,
  statusChipColors,
  WarrantyStatusLabels,
  type WarrantyStatusKind,
} from '@/shared/presentation/constants/theme';
import { useAppTheme } from '@/shared/presentation/providers/app-theme-provider';

export interface StatusChipProps {
  readonly status: WarrantyStatusKind;
  /** `lg` para el Detalle (12px, radio 7); por defecto el de las filas. */
  readonly size?: 'sm' | 'lg';
}

/** Chip de estado: Vigente / Por vencer / Vencida con los tokens del tema. */
export function StatusChip({ status, size = 'sm' }: StatusChipProps) {
  const { colors } = useAppTheme();
  const chip = statusChipColors(colors)[status];
  const large = size === 'lg';

  return (
    <View
      style={{
        backgroundColor: chip.bg,
        borderRadius: large ? 7 : 6,
        paddingHorizontal: large ? 8 : 7,
        paddingVertical: large ? 4 : 3,
        alignItems: 'center',
      }}>
      <Text
        style={{
          fontFamily: AppFonts.mono500,
          fontSize: large ? 12 : 11,
          color: chip.fg,
        }}>
        {WarrantyStatusLabels[status]}
      </Text>
    </View>
  );
}
