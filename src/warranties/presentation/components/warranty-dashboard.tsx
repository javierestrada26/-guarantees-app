import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { getCategoryCode } from '@/categories/presentation/utils/category-code';
import { AppButton } from '@/shared/presentation/components/app-button';
import { AppCard } from '@/shared/presentation/components/app-card';
import { AppSkeleton } from '@/shared/presentation/components/app-skeleton';
import { CategoryBadge } from '@/shared/presentation/components/category-badge';
import { EmptyState } from '@/shared/presentation/components/empty-state';
import { ScreenScroll } from '@/shared/presentation/components/screen-scroll';
import { StatusChip } from '@/shared/presentation/components/status-chip';
import {
  AppFonts,
  rgbaFromHex,
} from '@/shared/presentation/constants/theme';
import { formatDueText, formatIsoDate, formatMoney } from '@/shared/presentation/utils/format';
import { useAppTheme } from '@/shared/presentation/providers/app-theme-provider';
import { useToday } from '@/shared/presentation/hooks/use-today';
import { useWarrantyDashboard } from '@/warranties/presentation/hooks/use-warranty-dashboard';
import type { DashboardSummary } from '@/warranties/application/use-cases/get-warranty-dashboard.use-case';
import type { PurchaseItem } from '@/products/application/use-cases/list-purchase-items.use-case';
import { usePurchaseFiltersStore } from '@/products/presentation/stores/purchase-filters.store';

/** Encabezado: fecha mono en mayúsculas + título Bricolage de 34. */
function Header() {
  const { colors } = useAppTheme();
  const today = useToday();

  return (
    <View style={{ gap: 2 }}>
      <Text
        style={{
          fontFamily: AppFonts.mono500,
          fontSize: 12,
          color: colors.textSecondary,
          textTransform: 'uppercase',
          letterSpacing: 0.72,
        }}>
        {formatIsoDate(today)}
      </Text>
      <Text
        style={{
          fontFamily: AppFonts.display700,
          fontSize: 34,
          lineHeight: 36,
          color: colors.text,
          letterSpacing: -0.68,
        }}>
        Tus garantías
      </Text>
    </View>
  );
}

/** Tarjeta oscura de dinero protegido con barra y leyenda de estados. */
function ProtectedMoneyCard({ summary }: { readonly summary: DashboardSummary }) {
  const { colors } = useAppTheme();
  // Muted sobre la tarjeta `text`: 0.72 ≈ #B9B3A5 y 0.85 ≈ #CFC9BB.
  const faintOnCard = rgbaFromHex(colors.background, 0.72);
  const mutedOnCard = rgbaFromHex(colors.background, 0.85);

  return (
    <View
      style={{
        backgroundColor: colors.text,
        borderRadius: 22,
        padding: 20,
        gap: 14,
      }}>
      <Text
        style={{
          fontFamily: AppFonts.mono500,
          fontSize: 12,
          color: faintOnCard,
          textTransform: 'uppercase',
          letterSpacing: 0.72,
        }}>
        Dinero protegido
      </Text>
      <Text
        style={{
          fontFamily: AppFonts.mono500,
          fontSize: 40,
          lineHeight: 40,
          color: colors.background,
          letterSpacing: -1.2,
        }}>
        {formatMoney(summary.protectedAmount)}
      </Text>
      <Text style={{ fontFamily: AppFonts.sans400, fontSize: 14, color: mutedOnCard }}>
        en {summary.activeCount} garantías activas de {summary.totalCount} compras
      </Text>
      <View style={{ height: 8, borderRadius: 8, flexDirection: 'row', gap: 2, overflow: 'hidden' }}>
        <View style={{ flex: summary.activeWarranties, backgroundColor: colors.success }} />
        <View style={{ flex: summary.expiringWarranties, backgroundColor: colors.warning }} />
        <View style={{ flex: summary.expiredWarranties, backgroundColor: colors.dangerBar }} />
      </View>
      <View style={{ flexDirection: 'row', gap: 14, flexWrap: 'wrap' }}>
        <Text style={{ fontFamily: AppFonts.mono400, fontSize: 12, color: mutedOnCard }}>
          ● {summary.activeWarranties} vigentes
        </Text>
        <Text style={{ fontFamily: AppFonts.mono400, fontSize: 12, color: colors.warning }}>
          ● {summary.expiringWarranties} por vencer
        </Text>
        <Text style={{ fontFamily: AppFonts.mono400, fontSize: 12, color: colors.dangerBar }}>
          ● {summary.expiredWarranties} vencidas
        </Text>
      </View>
    </View>
  );
}

/** Par de tarjetas de métricas: vencimientos del mes y avisos a 30 días. */
function MetricCards({ summary }: { readonly summary: DashboardSummary }) {
  const { colors } = useAppTheme();

  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <AppCard style={{ flex: 1, gap: 6 }}>
        <Text
          style={{
            fontFamily: AppFonts.mono500,
            fontSize: 32,
            lineHeight: 32,
            color: colors.warningText,
          }}>
          {summary.expiringThisMonth}
        </Text>
        <Text style={{ fontFamily: AppFonts.sans400, fontSize: 13, color: colors.textStrong }}>
          vencen este mes
        </Text>
      </AppCard>
      <AppCard style={{ flex: 1, gap: 6 }}>
        <Text
          style={{
            fontFamily: AppFonts.mono500,
            fontSize: 32,
            lineHeight: 32,
            color: colors.text,
          }}>
          {summary.remindersNext30Days}
        </Text>
        <Text style={{ fontFamily: AppFonts.sans400, fontSize: 13, color: colors.textStrong }}>
          avisos en los próximos 30 días
        </Text>
      </AppCard>
    </View>
  );
}

/** Fila de próximo vencimiento: badge, nombre, tienda y chip de estado. */
function UpcomingRow({ item }: { readonly item: PurchaseItem }) {
  const { colors } = useAppTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={item.product.name}
      onPress={() => router.push({ pathname: '/products/[id]', params: { id: item.product.id } })}
      style={({ pressed }) => [
        styles.upcomingRow,
        pressed ? { backgroundColor: rgbaFromHex(colors.text, 0.04) } : null,
      ]}>
      <CategoryBadge code={getCategoryCode(item.category.name)} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text
          numberOfLines={1}
          style={{ fontFamily: AppFonts.sans500, fontSize: 15, color: colors.text }}>
          {item.product.name}
        </Text>
        <Text
          numberOfLines={1}
          style={{ fontFamily: AppFonts.sans400, fontSize: 12.5, color: colors.textSecondary }}>
          {item.store?.name ?? 'Sin tienda'} · vence {formatIsoDate(item.warranty.endDate)}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 4 }}>
        <StatusChip status={item.status} />
        <Text style={{ fontFamily: AppFonts.mono400, fontSize: 12, color: colors.textStrong }}>
          {formatDueText(item.daysLeft)}
        </Text>
      </View>
    </Pressable>
  );
}

/** Skeleton que conserva el layout del Resumen durante la carga. */
function DashboardSkeleton() {
  return (
    <View style={{ gap: 18 }}>
      <View style={{ gap: 6 }}>
        <AppSkeleton style={{ width: 110, height: 12, borderRadius: 6 }} />
        <AppSkeleton style={{ width: 190, height: 34, borderRadius: 10 }} />
      </View>
      <AppSkeleton style={{ height: 196, borderRadius: 22 }} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <AppSkeleton style={{ flex: 1, height: 90, borderRadius: 18 }} />
        <AppSkeleton style={{ flex: 1, height: 90, borderRadius: 18 }} />
      </View>
      <AppSkeleton style={{ width: 200, height: 20, borderRadius: 8 }} />
      <AppSkeleton style={{ height: 296, borderRadius: 18 }} />
    </View>
  );
}

/**
 * Pantalla Resumen (SPEC 11): dinero protegido, barra de estados, métricas
 * y próximos vencimientos, alimentada por `GetWarrantyDashboardUseCase`
 * mediante React Query.
 */
export function WarrantyDashboard() {
  const { colors } = useAppTheme();
  const query = useWarrantyDashboard();
  const setStatus = usePurchaseFiltersStore((state) => state.setStatus);

  if (query.isPending) {
    return (
      <ScreenScroll>
        <View style={styles.section}>
          <DashboardSkeleton />
        </View>
      </ScreenScroll>
    );
  }

  if (query.isError) {
    return (
      <ScreenScroll>
        <View style={[styles.section, { gap: 18 }]}>
          <Text
            style={{
              fontFamily: AppFonts.display700,
              fontSize: 34,
              lineHeight: 36,
              color: colors.text,
              letterSpacing: -0.68,
            }}>
            Tus garantías
          </Text>
          <EmptyState message="No se pudo cargar el resumen." />
          <AppButton variant="outline" label="Reintentar" onPress={() => query.refetch()} />
        </View>
      </ScreenScroll>
    );
  }

  const summary = query.data;

  return (
    <ScreenScroll>
      <View style={styles.section}>
        <Header />

        {summary.totalCount === 0 ? (
          <View style={{ gap: 12, alignItems: 'flex-start' }}>
            <EmptyState message="Aún no hay compras registradas." />
            <AppButton
              variant="primary"
              label="Registrar la primera compra"
              onPress={() => router.push('/purchases/new')}
              style={{ alignSelf: 'stretch' }}
            />
          </View>
        ) : (
          <>
            <ProtectedMoneyCard summary={summary} />
            <MetricCards summary={summary} />

            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
              <Text
                style={{
                  fontFamily: AppFonts.display600,
                  fontSize: 19,
                  color: colors.text,
                }}>
                Próximos vencimientos
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  // Igual que el prototipo: «Ver todas» resetea el estado.
                  setStatus('all');
                  router.push('/purchases');
                }}
                style={({ pressed }) => (pressed ? { opacity: 0.7 } : null)}>
                <Text
                  style={{
                    fontFamily: AppFonts.sans500,
                    fontSize: 14,
                    color: colors.primary,
                  }}>
                  Ver todas
                </Text>
              </Pressable>
            </View>

            <AppCard padding={0} style={{ overflow: 'hidden' }}>
              {summary.upcoming.map((item, index) => (
                <View key={item.product.id}>
                  {index > 0 ? (
                    <View style={{ height: 1, backgroundColor: colors.borderFaint }} />
                  ) : null}
                  <UpcomingRow item={item} />
                </View>
              ))}
            </AppCard>
          </>
        )}
      </View>
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({
  section: {
    paddingHorizontal: 20,
    paddingTop: 8,
    gap: 18,
  },
  upcomingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
});
