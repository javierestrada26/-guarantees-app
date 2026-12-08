import { StyleSheet, Text, View } from 'react-native';

import { AppButton } from '@/shared/presentation/components/app-button';
import { AppSheet } from '@/shared/presentation/components/app-sheet';
import { AppFonts } from '@/shared/presentation/constants/theme';
import { useAppTheme } from '@/shared/presentation/providers/app-theme-provider';

export interface ConfirmSheetProps {
  readonly visible: boolean;
  readonly title: string;
  readonly description: string;
  readonly confirmLabel: string;
  /** Ejecuta la acción y cierra la hoja (la acción es destructiva). */
  readonly onConfirm: () => void;
  /** Cancelar nunca modifica datos: solo cierra la hoja. */
  readonly onCancel: () => void;
}

/**
 * Hoja de confirmación (SPEC 12): pide una decisión explícita antes de
 * una acción destructiva con datos persistentes (eliminar una compra,
 * restaurar datos de ejemplo).
 *
 * - Cancelar (o tocar el fondo) cierra sin tocar ningún dato.
 * - Confirmar delega en `onConfirm`; el llamador cierra la hoja junto
 *   con la acción para que un fallo no la deje abierta en falso.
 */
export function ConfirmSheet({
  visible,
  title,
  description,
  confirmLabel,
  onConfirm,
  onCancel,
}: ConfirmSheetProps) {
  const { colors } = useAppTheme();

  return (
    <AppSheet visible={visible} onClose={onCancel}>
      <View style={{ gap: 6 }}>
        <Text
          style={{ fontFamily: AppFonts.display700, fontSize: 24, color: colors.text }}>
          {title}
        </Text>
        <Text
          style={{
            fontFamily: AppFonts.sans400,
            fontSize: 14,
            lineHeight: 20,
            color: colors.textSecondary,
          }}>
          {description}
        </Text>
      </View>

      <View style={styles.buttons}>
        <AppButton variant="primary" label={confirmLabel} onPress={onConfirm} />
        <AppButton variant="outline" label="Cancelar" onPress={onCancel} />
      </View>
    </AppSheet>
  );
}

const styles = StyleSheet.create({
  buttons: {
    gap: 8,
  },
});
