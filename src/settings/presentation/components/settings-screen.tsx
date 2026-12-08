import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { createMoney, type CurrencyCode } from '@/shared/domain/value-objects/money.vo';
import { AppCard } from '@/shared/presentation/components/app-card';
import { AppSegmentedControl } from '@/shared/presentation/components/app-segmented-control';
import { AppSwitch } from '@/shared/presentation/components/app-switch';
import { ConfirmSheet } from '@/shared/presentation/components/confirm-sheet';
import { ScreenScroll } from '@/shared/presentation/components/screen-scroll';
import { AppFonts } from '@/shared/presentation/constants/theme';
import { formatMoney } from '@/shared/presentation/utils/format';
import { useAppTheme } from '@/shared/presentation/providers/app-theme-provider';
import { useResetDemoData } from '@/shared/presentation/hooks/use-reset-demo-data';
import { useCreateBackup } from '@/backups/presentation/hooks/use-create-backup';
import { useRestoreBackup } from '@/backups/presentation/hooks/use-restore-backup';
import { useSettings } from '@/settings/presentation/hooks/use-settings';
import { useUpdateSettings } from '@/settings/presentation/hooks/use-update-settings';
import { useWarrantyDashboard } from '@/warranties/presentation/hooks/use-warranty-dashboard';
import type { Settings, Theme } from '@/settings/domain/entities/settings.entity';
import { useAppUiStore } from '@/shared/presentation/stores/app-ui.store';

/** Monedas del segmento, igual que el prototipo. */
const CURRENCY_OPTIONS: readonly { label: string; value: CurrencyCode }[] = [
  { label: 'CLP', value: 'CLP' },
  { label: 'USD', value: 'USD' },
  { label: 'EUR', value: 'EUR' },
  { label: 'MXN', value: 'MXN' },
];

/** Temas del segmento: el prototipo solo ofrece claro y oscuro. */
const THEME_OPTIONS = [
  { label: 'Claro', value: 'light' as const },
  { label: 'Oscuro', value: 'dark' as const },
];

/** Meses por defecto para nuevas compras (persistidos en `Settings`). */
const DEFAULT_MONTHS_OPTIONS = [
  { label: '6 meses', value: 6 as const },
  { label: '12 meses', value: 12 as const },
  { label: '24 meses', value: 24 as const },
  { label: '36 meses', value: 36 as const },
];

/** Avisos fijos del prototipo. */
const REMINDER_OFFSETS = [30, 7] as const;

/** Etiqueta de sección: PREFERENCIAS / NUEVAS COMPRAS / TUS DATOS. */
function SectionLabel({ children }: { readonly children: string }) {
  const { colors } = useAppTheme();

  return (
    <Text
      style={{
        fontFamily: AppFonts.mono500,
        fontSize: 11,
        color: colors.textSecondary,
        textTransform: 'uppercase',
        letterSpacing: 0.66,
      }}>
      {children}
    </Text>
  );
}

/** Encabezado de fila dentro de una tarjeta: título 15 500. */
function RowTitle({ children }: { readonly children: string }) {
  const { colors } = useAppTheme();

  return (
    <Text style={{ fontFamily: AppFonts.sans500, fontSize: 15, color: colors.text }}>
      {children}
    </Text>
  );
}

/** Fila de botón de «Tus datos» con detalle a la derecha. */
function DataRow({
  label,
  detail,
  danger,
  onPress,
}: {
  readonly label: string;
  readonly detail?: string;
  readonly danger?: boolean;
  readonly onPress: () => void;
}) {
  const { colors } = useAppTheme();

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.dataRow,
        pressed ? { backgroundColor: colors.selected } : null,
      ]}>
      <Text
        style={{
          fontFamily: AppFonts.sans400,
          fontSize: 15,
          color: danger ? colors.danger : colors.text,
        }}>
        {label}
      </Text>
      {detail !== undefined ? (
        <Text
          style={{ fontFamily: AppFonts.mono400, fontSize: 12, color: colors.textSecondary }}>
          {detail}
        </Text>
      ) : null}
    </Pressable>
  );
}

/** Interruptor de «Avisar N días antes». */
function ReminderRow({
  offsetDays,
  enabled,
  onToggle,
}: {
  readonly offsetDays: number;
  readonly enabled: boolean;
  readonly onToggle: (enabled: boolean) => void;
}) {
  const { colors } = useAppTheme();

  return (
    <View style={styles.reminderRow}>
      <View style={{ flex: 1, gap: 2 }}>
        <RowTitle>{`Avisar ${offsetDays} días antes`}</RowTitle>
        <Text
          style={{ fontFamily: AppFonts.sans400, fontSize: 12.5, color: colors.textSecondary }}>
          Antes de que venza la garantía
        </Text>
      </View>
      <AppSwitch value={enabled} onChange={onToggle} />
    </View>
  );
}

/** Pantalla Ajustes (SPEC 11). */
export function SettingsScreen() {
  const { colors } = useAppTheme();
  const settingsQuery = useSettings();
  const updateSettings = useUpdateSettings();
  const resetDemoData = useResetDemoData();
  const dashboardQuery = useWarrantyDashboard();
  const createBackup = useCreateBackup();
  const restoreBackup = useRestoreBackup();
  const showToast = useAppUiStore((state) => state.showToast);
  const [confirmingRestore, setConfirmingRestore] = useState(false);
  const [confirmingBackupRestore, setConfirmingBackupRestore] = useState(false);

  const settings: Settings | undefined = settingsQuery.data;
  const total = dashboardQuery.data?.totalCount ?? 0;

  const changeTheme = (theme: 'light' | 'dark') => {
    updateSettings.mutate({ theme: theme as Theme });
  };

  const changeCurrency = (currency: CurrencyCode) => {
    updateSettings.mutate({ currency });
  };

  const toggleReminder = (offsetDays: number, enabled: boolean) => {
    if (settings === undefined) {
      return;
    }
    const current = settings.reminderOffsetsDays;
    const next = enabled
      ? [...new Set([offsetDays, ...current])]
      : current.filter((offset) => offset !== offsetDays);
    updateSettings.mutate({ reminderOffsetsDays: next });
  };

  const handleRestore = async () => {
    setConfirmingRestore(false);
    await resetDemoData();
    showToast('Datos de ejemplo restaurados');
  };

  /**
   * Exporta el respaldo real (SPEC 13): comparte/descarga el JSON con
   * todas las compras y ajustes. Un fallo de plataforma muestra su
   * mensaje sin inventar un export que no ocurrió.
   */
  const handleCreateBackup = () => {
    if (createBackup.isPending) {
      return; // Ya hay una exportación en curso (p. ej. share sheet abierta).
    }
    createBackup.mutate(undefined, {
      onSuccess: (result) => {
        showToast(`Respaldo exportado · ${result.purchasesCount} compras`);
      },
      onError: (error) => {
        showToast(error instanceof Error ? error.message : 'No se pudo exportar el respaldo');
      },
    });
  };

  /**
   * Restaura el respaldo real (SPEC 13) tras la confirmación: abre el
   * selector de archivos, valida el documento y reemplaza todos los
   * datos. Cancelar el selector no toca nada (sin toast engañoso) y un
   * archivo inválido muestra `Archivo JSON no válido` tal cual.
   */
  const handleRestoreBackup = () => {
    if (restoreBackup.isPending) {
      return; // El selector de archivos ya está abierto.
    }
    setConfirmingBackupRestore(false);
    restoreBackup.mutate(undefined, {
      onSuccess: (result) => {
        if (!result.restored) {
          return; // Canceló la selección: nada cambió, nada que anunciar.
        }
        showToast(`Respaldo importado · ${result.purchasesCount} compras`);
      },
      onError: (error) => {
        // `BackupFileInvalidError` llega con el mensaje canónico
        // «Archivo JSON no válido»; el resto muestra su causa real.
        showToast(error instanceof Error ? error.message : 'No se pudo restaurar el respaldo');
      },
    });
  };

  return (
    <ScreenScroll>
      <View style={styles.section}>
        <Text style={styles.title}>Ajustes</Text>

        <View style={{ gap: 10 }}>
          <SectionLabel>Preferencias</SectionLabel>
          <AppCard padding={0}>
            <View style={styles.cardSection}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                <RowTitle>Moneda</RowTitle>
                <Text
                  style={{ fontFamily: AppFonts.mono400, fontSize: 12, color: colors.textSecondary }}>
                  {settings !== undefined
                    ? formatMoney(createMoney(129999000, settings.currency))
                    : ''}
                </Text>
              </View>
              <AppSegmentedControl
                options={CURRENCY_OPTIONS}
                value={settings?.currency ?? 'CLP'}
                onChange={changeCurrency}
                radius={10}
              />
            </View>
            <View style={[styles.cardSection, styles.cardSectionLast]}>
              <RowTitle>Tema</RowTitle>
              <AppSegmentedControl
                options={THEME_OPTIONS}
                value={settings?.theme === 'dark' ? 'dark' : 'light'}
                onChange={changeTheme}
                radius={10}
              />
            </View>
          </AppCard>
        </View>

        <View style={{ gap: 10 }}>
          <SectionLabel>Nuevas compras</SectionLabel>
          <AppCard padding={0}>
            <View style={styles.cardSection}>
              <RowTitle>Garantía por defecto</RowTitle>
              <AppSegmentedControl
                options={DEFAULT_MONTHS_OPTIONS}
                value={settings?.defaultWarrantyMonths ?? 12}
                onChange={(defaultWarrantyMonths) =>
                  updateSettings.mutate({ defaultWarrantyMonths })
                }
                radius={10}
              />
            </View>
            {REMINDER_OFFSETS.map((offsetDays) => (
              <View key={offsetDays}>
                <View style={{ height: 1, backgroundColor: colors.borderFaint }} />
                <ReminderRow
                  offsetDays={offsetDays}
                  enabled={settings?.reminderOffsetsDays.includes(offsetDays) ?? false}
                  onToggle={(enabled) => toggleReminder(offsetDays, enabled)}
                />
              </View>
            ))}
          </AppCard>
        </View>

        <View style={{ gap: 10 }}>
          <SectionLabel>Tus datos</SectionLabel>
          <AppCard padding={0}>
            <DataRow
              label="Crear respaldo"
              detail={`${total} compras`}
              onPress={handleCreateBackup}
            />
            <View style={{ height: 1, backgroundColor: colors.borderFaint }} />
            <DataRow
              label="Restaurar respaldo…"
              onPress={() => setConfirmingBackupRestore(true)}
            />
            <View style={{ height: 1, backgroundColor: colors.borderFaint }} />
            <DataRow
              label="Restaurar datos de ejemplo"
              danger
              onPress={() => setConfirmingRestore(true)}
            />
          </AppCard>
        </View>

        {/* Confirmación de restauración de respaldo (SPEC 13): restaurar
            reemplaza TODOS los datos, incluidos categorías, tiendas y
            ajustes. Confirmar abre el selector de archivos; cancelar no
            modifica nada. */}
        <ConfirmSheet
          visible={confirmingBackupRestore}
          title="Restaurar respaldo"
          description="Se reemplazan todos tus datos actuales —compras, categorías, tiendas, avisos y ajustes— por los del archivo de respaldo que elijas. Esta acción no se puede deshacer."
          confirmLabel="Elegir archivo"
          onConfirm={() => {
            handleRestoreBackup();
          }}
          onCancel={() => setConfirmingBackupRestore(false)}
        />

        {/* Confirmación de restauración (SPEC 12): cancelar no modifica datos. */}
        <ConfirmSheet
          visible={confirmingRestore}
          title="Restaurar datos de ejemplo"
          description="Se reemplazan tus compras actuales por las ocho de ejemplo del prototipo. Categorías, tiendas y ajustes no cambian. Esta acción no se puede deshacer."
          confirmLabel="Restaurar datos"
          onConfirm={() => {
            void handleRestore();
          }}
          onCancel={() => setConfirmingRestore(false)}
        />
      </View>
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({
  section: {
    paddingHorizontal: 20,
    paddingTop: 8,
    gap: 20,
  },
  title: {
    fontFamily: AppFonts.display700,
    fontSize: 34,
    lineHeight: 36,
    letterSpacing: -0.68,
  },
  cardSection: {
    padding: 14,
    gap: 9,
  },
  cardSectionLast: {
    borderBottomWidth: 0,
  },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  dataRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 15,
    paddingHorizontal: 14,
  },
});
