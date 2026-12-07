import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { ReactNode } from 'react';

import { rgbaFromHex } from '@/shared/presentation/constants/theme';
import { useAppTheme } from '@/shared/presentation/providers/app-theme-provider';

export interface AppSheetProps {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly children: ReactNode;
}

/**
 * Hoja inferior del prototipo: overlay `rgba(27,26,23,.4)`, panel sobre el
 * token `background` con esquinas superiores de 28, tirador de 40×5 y
 * contenido con separación de 16. Sin animación, igual que la referencia.
 */
export function AppSheet({ visible, onClose, children }: AppSheetProps) {
  const { colors } = useAppTheme();

  if (!visible) {
    return null;
  }

  return (
    <Modal
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
      transparent
      visible={visible}>
      <View style={styles.layer}>
        <Pressable
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(27, 26, 23, 0.4)' }]}
        />
        <View
          style={[
            styles.panel,
            { backgroundColor: colors.background },
          ]}>
          <View
            style={[
              styles.handle,
              { backgroundColor: rgbaFromHex(colors.text, 0.2) },
            ]}
          />
          <ScrollView contentContainerStyle={styles.content}>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  layer: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  panel: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 10,
    paddingHorizontal: 20,
    paddingBottom: 40,
    maxHeight: '86%',
  },
  handle: {
    width: 40,
    height: 5,
    borderRadius: 5,
    alignSelf: 'center',
    marginBottom: 16,
  },
  content: {
    gap: 16,
  },
});
