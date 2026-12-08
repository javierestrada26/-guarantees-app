import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import {
  getWarrantyStatus,
  type Warranty,
} from '@/warranties/domain/entities/warranty.entity';
import { daysBetween } from '@/shared/domain/value-objects/iso-date.vo';
import { useSetReminderEnabled } from '@/reminders/presentation/hooks/use-set-reminder-enabled';
import { AppButton } from '@/shared/presentation/components/app-button';
import { AppCard } from '@/shared/presentation/components/app-card';
import { AppSkeleton } from '@/shared/presentation/components/app-skeleton';
import { AppSwitch } from '@/shared/presentation/components/app-switch';
import { EmptyState } from '@/shared/presentation/components/empty-state';
import { ScreenScroll } from '@/shared/presentation/components/screen-scroll';
import { StatusChip } from '@/shared/presentation/components/status-chip';
import {
  AppFonts,
  rgbaFromHex,
} from '@/shared/presentation/constants/theme';
import { formatIsoDate, formatMoney } from '@/shared/presentation/utils/format';
import { useAppTheme } from '@/shared/presentation/providers/app-theme-provider';
import { useAttachReceipt } from '@/products/presentation/hooks/use-attach-receipt';
import { useDeletePurchase } from '@/products/presentation/hooks/use-delete-purchase';
import { ConfirmSheet } from '@/shared/presentation/components/confirm-sheet';
import { usePurchaseDetails } from '@/products/presentation/hooks/use-purchase-details';
import { ExtendWarrantySheet } from '@/warranties/presentation/components/extend-warranty-sheet';
import { ClaimDocumentSheet } from '@/claims/presentation/components/claim-document-sheet';
import type { Reminder } from '@/reminders/domain/entities/reminder.entity';
import { useAppUiStore } from '@/shared/presentation/stores/app-ui.store';

/** Flecha «‹» del botón Volver, dibujada con vistas. */
function ChevronLeft({ color }: { readonly color: string }) {
  return (
    <View style={{ width: 9, height: 14, justifyContent: 'center' }}>
      <View
        style={{
          position: 'absolute',
          top: 1.5,
          left: 2,
          width: 7,
          height: 1.8,
          borderRadius: 2,
          backgroundColor: color,
          transform: [{ rotate: '45deg' }],
        }}
      />
      <View
        style={{
          position: 'absolute',
          bottom: 1.5,
          left: 2,
          width: 7,
          height: 1.8,
          borderRadius: 2,
          backgroundColor: color,
          transform: [{ rotate: '-45deg' }],
        }}
      />
    </View>
  );
}

/** Botón píldora Volver del prototipo. */
function BackButton() {
  const { colors } = useAppTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Volver"
      onPress={() => router.back()}
      style={({ pressed }) => [
        styles.backButton,
        {
          backgroundColor: colors.surface,
          borderColor: rgbaFromHex(colors.text, 0.1),
        },
        pressed ? { opacity: 0.85 } : null,
      ]}>
      <ChevronLeft color={colors.text} />
      <Text style={{ fontFamily: AppFonts.sans400, fontSize: 14, color: colors.text }}>
        Volver
      </Text>
    </Pressable>
  );
}

/** Color del segmento según el tipo de garantía (mapa SEG del prototipo). */
function segmentColor(warranty: Warranty, text: string, success: string, warning: string) {
  switch (warranty.type) {
    case 'manufacturer':
      return text;
    case 'store':
      return success;
    case 'extended':
      return warning;
  }
}

/** Etiqueta de la cobertura: fábrica, meses extra o póliza con proveedor. */
function coverageLabel(warranty: Warranty): string {
  switch (warranty.type) {
    case 'manufacturer':
      return 'Garantía de fábrica';
    case 'store':
      return 'Meses extra';
    case 'extended':
      return `Póliza · ${warranty.provider}`;
  }
}

/** Línea de tiempo: marca HOY y los segmentos de cobertura apilados. */
function CoverageTimeline({
  warranties,
  todayPct,
}: {
  readonly warranties: readonly Warranty[];
  readonly todayPct: number;
}) {
  const { colors } = useAppTheme();

  return (
    <View style={{ paddingTop: 14 }}>
      <Text
        style={{
          position: 'absolute',
          top: 0,
          left: `${todayPct}%`,
          transform: [{ translateX: '-50%' }],
          fontFamily: AppFonts.mono500,
          fontSize: 10,
          color: colors.text,
        }}>
        HOY
      </Text>
      <View
        style={{
          position: 'absolute',
          top: 13,
          bottom: -4,
          left: `${todayPct}%`,
          width: 2,
          marginLeft: -1,
          backgroundColor: colors.text,
          zIndex: 1,
        }}
      />
      <View style={{ flexDirection: 'row', gap: 3, height: 12 }}>
        {warranties.map((warranty) => (
          <View
            key={warranty.id}
            style={{
              flex: warranty.durationMonths,
              borderRadius: 4,
              backgroundColor: segmentColor(
                warranty,
                colors.text,
                colors.success,
                colors.warning,
              ),
            }}
          />
        ))}
      </View>
    </View>
  );
}

/** Fila de la leyenda de coberturas con su rango de fechas. */
function CoverageRow({ warranty }: { readonly warranty: Warranty }) {
  const { colors } = useAppTheme();

  return (
    <View style={styles.coverageRow}>
      <View
        style={{
          width: 10,
          height: 10,
          borderRadius: 3,
          backgroundColor: segmentColor(warranty, colors.text, colors.success, colors.warning),
        }}
      />
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <Text style={{ fontFamily: AppFonts.sans500, fontSize: 14, color: colors.text }}>
          {coverageLabel(warranty)}
        </Text>
        <Text
          style={{ fontFamily: AppFonts.mono400, fontSize: 12, color: colors.textSecondary }}>
          {formatIsoDate(warranty.startDate)} → {formatIsoDate(warranty.endDate)}
        </Text>
      </View>
      <Text style={{ fontFamily: AppFonts.mono500, fontSize: 13, color: colors.text }}>
        +{warranty.durationMonths} m
      </Text>
    </View>
  );
}

/** Miniatura del recibo: papel blanco rotado con líneas simuladas. */
function ReceiptThumbnail({ storeName, priceShort }: { readonly storeName: string; readonly priceShort: string }) {
  return (
    <View
      style={{
        width: 74,
        height: 96,
        backgroundColor: '#FFFFFF',
        transform: [{ rotate: '-3deg' }],
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.12,
        shadowRadius: 8,
        elevation: 4,
        paddingVertical: 8,
        paddingHorizontal: 7,
        gap: 4,
      }}>
      <Text
        style={{
          fontFamily: AppFonts.mono500,
          fontSize: 7,
          color: '#333333',
          textAlign: 'center',
        }}>
        {storeName.toUpperCase()}
      </Text>
      <View style={{ height: 2, backgroundColor: '#DDDDDD' }} />
      <View style={{ height: 2, backgroundColor: '#DDDDDD', width: '70%' }} />
      <View style={{ height: 2, backgroundColor: '#DDDDDD' }} />
      <View style={{ height: 2, backgroundColor: '#DDDDDD', width: '55%' }} />
      <View style={{ marginTop: 'auto', flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ fontFamily: AppFonts.mono500, fontSize: 6, color: '#333333' }}>TOTAL</Text>
        <Text style={{ fontFamily: AppFonts.mono500, fontSize: 6, color: '#333333' }}>{priceShort}</Text>
      </View>
    </View>
  );
}

/** Interruptor de un aviso con su detalle de estado. */
function ReminderRow({
  reminder,
  today,
  onToggle,
}: {
  readonly reminder: Reminder;
  readonly today: string;
  readonly onToggle: (reminder: Reminder, enabled: boolean) => void;
}) {
  const { colors } = useAppTheme();
  const past = reminder.fireAt <= today;
  const on = reminder.status === 'scheduled';
  const detail = past
    ? `Fecha pasada · ${formatIsoDate(reminder.fireAt)}`
    : on
      ? `Programado para el ${formatIsoDate(reminder.fireAt)}`
      : 'Desactivado';

  return (
    <View style={styles.reminderRow}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontFamily: AppFonts.sans500, fontSize: 15, color: colors.text }}>
          {reminder.offsetDays} días antes
        </Text>
        <Text
          style={{ fontFamily: AppFonts.mono400, fontSize: 12, color: colors.textSecondary }}>
          {detail}
        </Text>
      </View>
      {/* Sin `disabled`: una fecha pasada al reactivar devuelve el error de
          aplicación, y la pantalla lo muestra como toast (como el prototipo). */}
      <AppSwitch value={on} onChange={() => onToggle(reminder, !on)} />
    </View>
  );
}

/** Skeleton que conserva el layout del detalle durante la carga. */
function DetailsSkeleton() {
  return (
    <View style={{ gap: 16 }}>
      <AppSkeleton style={{ width: 96, height: 40, borderRadius: 999 }} />
      <View style={{ gap: 6 }}>
        <AppSkeleton style={{ width: 220, height: 12, borderRadius: 6 }} />
        <AppSkeleton style={{ width: 250, height: 30, borderRadius: 10 }} />
        <AppSkeleton style={{ width: 200, height: 18, borderRadius: 7 }} />
      </View>
      <AppSkeleton style={{ height: 300, borderRadius: 20 }} />
      <View style={{ gap: 10 }}>
        <AppSkeleton style={{ width: 56, height: 11, borderRadius: 6 }} />
        <AppSkeleton style={{ height: 120, borderRadius: 18 }} />
      </View>
      <View style={{ gap: 10 }}>
        <AppSkeleton style={{ width: 210, height: 11, borderRadius: 6 }} />
        <AppSkeleton style={{ height: 124, borderRadius: 18 }} />
      </View>
      <AppSkeleton style={{ height: 54, borderRadius: 16 }} />
    </View>
  );
}

/**
 * Pantalla Detalle de compra (SPEC 11): línea de tiempo con HOY, segmentos
 * de cobertura, recibo o botón de adjuntar, avisos con interruptores y
 * acciones de eliminar y exportar.
 */
export function PurchaseDetails({ productId }: { readonly productId: string }) {
  const { colors } = useAppTheme();
  const detailsQuery = usePurchaseDetails(productId);
  const deletePurchase = useDeletePurchase();
  const attachReceipt = useAttachReceipt();
  const setReminderEnabled = useSetReminderEnabled();
  const openSheet = useAppUiStore((state) => state.openSheet);
  const showToast = useAppUiStore((state) => state.showToast);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  if (detailsQuery.isPending) {
    return (
      <ScreenScroll>
        <View style={styles.section}>
          <DetailsSkeleton />
        </View>
      </ScreenScroll>
    );
  }

  if (detailsQuery.isError) {
    return (
      <ScreenScroll>
        <View style={[styles.section, { gap: 16 }]}>
          <BackButton />
          <EmptyState message="No se pudo cargar la compra." />
          <AppButton
            variant="outline"
            label="Reintentar"
            onPress={() => detailsQuery.refetch()}
          />
        </View>
      </ScreenScroll>
    );
  }

  const details = detailsQuery.data;
  const lastWarranty = details.warranties[details.warranties.length - 1];
  const status =
    lastWarranty !== undefined
      ? getWarrantyStatus(lastWarranty, details.today, details.expiringThresholdDays)
      : undefined;
  const daysLeft =
    lastWarranty !== undefined ? daysBetween(details.today, lastWarranty.endDate) : 0;
  const dueLong =
    daysLeft < 0
      ? `Venció hace ${-daysLeft} días`
      : daysLeft === 0
        ? 'Vence hoy'
        : `Faltan ${daysLeft} días de cobertura`;
  const totalDays =
    lastWarranty !== undefined
      ? Math.max(1, daysBetween(details.product.purchaseDate, lastWarranty.endDate))
      : 1;
  const progress =
    lastWarranty !== undefined
      ? Math.min(1, Math.max(0, daysBetween(details.product.purchaseDate, details.today) / totalDays))
      : 0;

  const handleDelete = () => {
    setConfirmingDelete(false);
    deletePurchase.mutate(productId, {
      onSuccess: (result) => {
        // Un fallo de archivo no revierte el borrado: se informa el conteo.
        showToast(
          result.failedFiles > 0
            ? `Compra eliminada, pero no pudimos borrar ${result.failedFiles} archivos`
            : 'Compra eliminada',
        );
        router.back();
      },
    });
  };

  const handleAttach = () => {
    attachReceipt.mutate(productId, {
      onSuccess: () => showToast('Recibo adjuntado'),
    });
  };

  const handleToggleReminder = (reminder: Reminder, enabled: boolean) => {
    setReminderEnabled.mutate(
      { productId, reminderId: reminder.id, enabled },
      {
        onSuccess: (result) => {
          if (enabled) {
            showToast(
              result.notificationScheduled
                ? `Aviso programado · ${formatIsoDate(result.reminder.fireAt)}`
                : 'Recordatorio guardado sin notificación del sistema',
            );
          } else {
            showToast(
              result.notificationCancelFailed
                ? 'Aviso desactivado, pero la notificación podría seguir programada'
                : 'Aviso cancelado',
            );
          }
        },
        onError: (error) => {
          showToast(error instanceof Error ? error.message : 'No se pudo actualizar el aviso');
        },
      },
    );
  };

  return (
    <ScreenScroll>
      <View style={styles.section}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <BackButton />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Eliminar compra"
            onPress={() => setConfirmingDelete(true)}
            style={({ pressed }) => (pressed ? { opacity: 0.7 } : null)}>
            <Text style={{ fontFamily: AppFonts.sans400, fontSize: 14, color: colors.danger }}>
              Eliminar
            </Text>
          </Pressable>
        </View>

        <View style={{ gap: 6 }}>
          <Text
            style={{
              fontFamily: AppFonts.mono500,
              fontSize: 12,
              color: colors.textSecondary,
              textTransform: 'uppercase',
              letterSpacing: 0.72,
            }}>
            {details.category.name} · {details.store?.name ?? 'Sin tienda'}
          </Text>
          <Text
            style={{
              fontFamily: AppFonts.display700,
              fontSize: 30,
              lineHeight: 32,
              letterSpacing: -0.6,
              color: colors.text,
            }}>
            {details.product.name}
          </Text>
          <Text
            style={{
              fontFamily: AppFonts.mono500,
              fontSize: 18,
              color: colors.textStrong,
            }}>
            {details.product.purchasePrice !== undefined
              ? formatMoney(details.product.purchasePrice)
              : 'Sin precio'}{' '}
            · {formatIsoDate(details.product.purchaseDate)}
          </Text>
        </View>

        {lastWarranty === undefined ? (
          <EmptyState message="Esta compra no tiene garantías registradas." />
        ) : (
          <AppCard padding={18} radius={20} style={{ gap: 14 }}>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: 10,
              }}>
              <View style={{ gap: 4 }}>
                <Text style={{ fontFamily: AppFonts.sans400, fontSize: 13, color: colors.textSecondary }}>
                  Vence el
                </Text>
                <Text
                  style={{
                    fontFamily: AppFonts.display600,
                    fontSize: 22,
                    color: colors.text,
                  }}>
                  {formatIsoDate(lastWarranty.endDate)}
                </Text>
              </View>
              <StatusChip status={status ?? 'expired'} size="lg" />
            </View>

            <CoverageTimeline warranties={details.warranties} todayPct={progress * 100} />

            <Text
              style={{ fontFamily: AppFonts.mono400, fontSize: 13, color: colors.textStrong }}>
              {dueLong}
            </Text>

            <View style={{ borderTopWidth: 1, borderTopColor: colors.border }}>
              {details.warranties.map((warranty, index) => (
                <View key={warranty.id}>
                  <View
                    style={{
                      borderBottomWidth: index === details.warranties.length - 1 ? 0 : 1,
                      borderBottomColor: colors.borderFaint,
                    }}
                  />
                  <CoverageRow warranty={warranty} />
                </View>
              ))}
            </View>

            <AppButton
              variant="dashed"
              label="+ Extender garantía"
              onPress={() => openSheet('extend')}
            />
          </AppCard>
        )}

        <View style={{ gap: 10 }}>
          <Text
            style={{
              fontFamily: AppFonts.mono500,
              fontSize: 11,
              color: colors.textSecondary,
              textTransform: 'uppercase',
              letterSpacing: 0.66,
            }}>
            Recibo
          </Text>
          {details.receipt !== null ? (
            <AppCard padding={12}>
              <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
                <ReceiptThumbnail
                  storeName={details.store?.name ?? 'Tienda'}
                  priceShort={
                    details.product.purchasePrice !== undefined
                      ? formatMoney(details.product.purchasePrice)
                      : '—'
                  }
                />
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <Text
                    numberOfLines={1}
                    style={{ fontFamily: AppFonts.sans500, fontSize: 14, color: colors.text }}>
                    {details.receipt.fileName}
                  </Text>
                  <Text
                    style={{ fontFamily: AppFonts.sans400, fontSize: 12.5, color: colors.textSecondary }}>
                    Guardado en el dispositivo
                  </Text>
                </View>
              </View>
            </AppCard>
          ) : (
            <AppButton
              variant="dashed"
              label="Sin recibo · Adjuntar foto"
              onPress={handleAttach}
              style={{ borderRadius: 18, paddingVertical: 20, height: undefined }}
            />
          )}
        </View>

        <View style={{ gap: 10 }}>
          <Text
            style={{
              fontFamily: AppFonts.mono500,
              fontSize: 11,
              color: colors.textSecondary,
              textTransform: 'uppercase',
              letterSpacing: 0.66,
            }}>
            Avisos antes del vencimiento
          </Text>
          <AppCard padding={0}>
            {details.reminders.map((reminder, index) => (
              <View key={reminder.id}>
                {index > 0 ? <View style={{ height: 1, backgroundColor: colors.borderFaint }} /> : null}
                <ReminderRow
                  reminder={reminder}
                  today={details.today}
                  onToggle={handleToggleReminder}
                />
              </View>
            ))}
          </AppCard>
        </View>

        <AppButton
          variant="primary"
          label="Exportar PDF para reclamo"
          onPress={() => openSheet('claim-document')}
        />

        {/* Hojas superpuestas del detalle (estado global de UI). */}
        <ExtendWarrantySheet productId={productId} currentEndDate={lastWarranty?.endDate} />
        <ClaimDocumentSheet details={details} />

        {/* Confirmación de borrado (SPEC 12): cancelar no modifica datos. */}
        <ConfirmSheet
          visible={confirmingDelete}
          title="Eliminar compra"
          description={`Se elimina «${details.product.name}» con sus garantías, avisos, reclamaciones y recibos. Esta acción no se puede deshacer.`}
          confirmLabel="Eliminar compra"
          onConfirm={handleDelete}
          onCancel={() => setConfirmingDelete(false)}
        />
      </View>
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({
  section: {
    paddingHorizontal: 20,
    paddingTop: 0,
    gap: 16,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 40,
    borderRadius: 999,
    borderWidth: 1,
    paddingLeft: 10,
    paddingRight: 14,
  },
  coverageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
  },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
});
