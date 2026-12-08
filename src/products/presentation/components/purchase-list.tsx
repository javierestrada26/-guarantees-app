import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { ReactNode } from 'react';
import { router } from 'expo-router';

import { getCategoryCode } from '@/categories/presentation/utils/category-code';
import { useCategories } from '@/categories/presentation/hooks/use-categories';
import { useStores } from '@/stores/presentation/hooks/use-stores';
import { AppButton } from '@/shared/presentation/components/app-button';
import { AppCard } from '@/shared/presentation/components/app-card';
import { AppSegmentedControl } from '@/shared/presentation/components/app-segmented-control';
import { AppSkeleton } from '@/shared/presentation/components/app-skeleton';
import { CategoryBadge } from '@/shared/presentation/components/category-badge';
import { EmptyState } from '@/shared/presentation/components/empty-state';
import { ScreenScroll } from '@/shared/presentation/components/screen-scroll';
import { StatusChip } from '@/shared/presentation/components/status-chip';
import {
  AppFonts,
  rgbaFromHex,
  type WarrantyStatusKind,
} from '@/shared/presentation/constants/theme';
import { formatDueText, formatMoney } from '@/shared/presentation/utils/format';
import { useAppTheme } from '@/shared/presentation/providers/app-theme-provider';
import { usePurchaseItems } from '@/products/presentation/hooks/use-purchase-items';
import type { PurchaseItem } from '@/products/application/use-cases/list-purchase-items.use-case';
import { usePurchaseFiltersStore } from '@/products/presentation/stores/purchase-filters.store';

const STATUS_OPTIONS = [
  { label: 'Todas', value: 'all' as const },
  { label: 'Vigente', value: 'active' as const },
  { label: 'Por vencer', value: 'expiring' as const },
  { label: 'Vencida', value: 'expired' as const },
];

/** Lupa de la búsqueda, dibujada con vistas (sin dependencias de iconos). */
function SearchIcon() {
  const { colors } = useAppTheme();

  return (
    <View style={{ width: 16, height: 16, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: 10,
          height: 10,
          borderRadius: 999,
          borderWidth: 1.6,
          borderColor: colors.textSecondary,
        }}
      />
      <View
        style={{
          position: 'absolute',
          right: 0.5,
          bottom: 1,
          width: 6,
          height: 1.6,
          borderRadius: 1,
          backgroundColor: colors.textSecondary,
          transform: [{ rotate: '45deg' }],
        }}
      />
    </View>
  );
}

/** Chip de filtro: píldora activa sobre `text` o inactiva de superficie. */
function FilterChip({
  label,
  active,
  onPress,
}: {
  readonly label: string;
  readonly active: boolean;
  readonly onPress: () => void;
}) {
  const { colors } = useAppTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: active ? colors.text : colors.surface,
          borderColor: active ? colors.text : colors.borderStrong,
        },
        pressed ? { opacity: 0.85 } : null,
      ]}>
      <Text
        style={{
          fontFamily: AppFonts.sans400,
          fontSize: 13,
          color: active ? colors.background : colors.textStrong,
        }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Fila de chips desplazable que sangra hasta el borde, como el prototipo. */
function ChipRow({ children }: { readonly children: ReactNode }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ marginHorizontal: -20, flexGrow: 0 }}
      contentContainerStyle={{ paddingHorizontal: 20, gap: 6, paddingBottom: 2 }}>
      {children}
    </ScrollView>
  );
}

/** Etiqueta de sección: CATEGORÍA / TIENDA. */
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

/** Tarjeta de compra: badge, nombre, tienda · precio, chip y vencimiento. */
function PurchaseCard({ item }: { readonly item: PurchaseItem }) {
  const { colors } = useAppTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={item.product.name}
      onPress={() => router.push({ pathname: '/products/[id]', params: { id: item.product.id } })}
      style={({ pressed }) => [
        styles.card,
        { borderColor: pressed ? rgbaFromHex(colors.text, 0.25) : colors.border },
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
          {item.store?.name ?? 'Sin tienda'} ·{' '}
          {item.product.purchasePrice !== undefined
            ? formatMoney(item.product.purchasePrice)
            : 'sin precio'}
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

/** Skeleton que conserva el layout del listado durante la carga. */
function PurchaseListSkeleton() {
  return (
    <View style={{ gap: 14 }}>
      <AppSkeleton style={{ width: 150, height: 34, borderRadius: 10 }} />
      <AppSkeleton style={{ height: 46, borderRadius: 14 }} />
      <AppSkeleton style={{ height: 38, borderRadius: 12 }} />
      <View style={{ gap: 8 }}>
        <AppSkeleton style={{ width: 80, height: 11, borderRadius: 6 }} />
        <AppSkeleton style={{ height: 32, borderRadius: 999 }} />
      </View>
      <View style={{ gap: 8 }}>
        <AppSkeleton style={{ width: 60, height: 11, borderRadius: 6 }} />
        <AppSkeleton style={{ height: 32, borderRadius: 999 }} />
      </View>
      <AppSkeleton style={{ height: 13, borderRadius: 7 }} />
      {[0, 1, 2, 3].map((i) => (
        <AppSkeleton key={i} style={{ height: 68, borderRadius: 16 }} />
      ))}
    </View>
  );
}

/**
 * Pantalla Compras (SPEC 11): búsqueda, segmento de estado, chips de
 * categoría y tienda, contador, limpieza de filtros y tarjetas. Los
 * filtros viven en el store efímero; los datos, en React Query.
 */
export function PurchaseList() {
  const { colors } = useAppTheme();
  const filters = usePurchaseFiltersStore();
  const categoriesQuery = useCategories();
  const storesQuery = useStores();
  const itemsQuery = usePurchaseItems({
    query: filters.query,
    categoryId: filters.categoryId ?? undefined,
    storeId: filters.storeId ?? undefined,
    status: filters.status,
  });

  const hasFilters =
    filters.query !== '' ||
    filters.categoryId !== null ||
    filters.storeId !== null ||
    filters.status !== 'all';

  const items = itemsQuery.data ?? [];
  const resultsLabel =
    items !== undefined ? `${items.length} ${items.length === 1 ? 'compra' : 'compras'}` : '';

  return (
    <ScreenScroll>
      <View style={styles.section}>
        {itemsQuery.isPending ? (
          <PurchaseListSkeleton />
        ) : itemsQuery.isError ? (
          <>
            <Text style={[styles.title, { color: colors.text }]}>Compras</Text>
            <EmptyState message="No se pudo cargar el listado." />
            <AppButton
              variant="outline"
              label="Reintentar"
              onPress={() => itemsQuery.refetch()}
            />
          </>
        ) : (
          <>
            <Text style={[styles.title, { color: colors.text }]}>Compras</Text>

            <View
              style={[
                styles.search,
                {
                  backgroundColor: colors.surface,
                  borderColor: rgbaFromHex(colors.text, 0.1),
                },
              ]}>
              <SearchIcon />
              <TextInput
                placeholder="Buscar producto o tienda"
                placeholderTextColor={colors.textSecondary}
                value={filters.query}
                onChangeText={filters.setQuery}
                style={{
                  flex: 1,
                  minWidth: 0,
                  fontFamily: AppFonts.sans400,
                  fontSize: 15,
                  color: colors.text,
                  padding: 0,
                }}
              />
            </View>

            <AppSegmentedControl
              options={STATUS_OPTIONS}
              value={filters.status}
              onChange={filters.setStatus}
              radius={12}
            />

            <View style={{ gap: 8 }}>
              <SectionLabel>Categoría</SectionLabel>
              {categoriesQuery.isPending ? (
                <AppSkeleton style={{ height: 32, borderRadius: 999 }} />
              ) : (
                <ChipRow>
                  <FilterChip
                    label="Todas"
                    active={filters.categoryId === null}
                    onPress={() => filters.setCategory(null)}
                  />
                  {(categoriesQuery.data ?? []).map((category) => (
                    <FilterChip
                      key={category.id}
                      label={category.name}
                      active={filters.categoryId === category.id}
                      onPress={() =>
                        filters.setCategory(
                          filters.categoryId === category.id ? null : category.id,
                        )
                      }
                    />
                  ))}
                </ChipRow>
              )}
              <View style={{ marginTop: 4 }}>
                <SectionLabel>Tienda</SectionLabel>
              </View>
              {storesQuery.isPending ? (
                <AppSkeleton style={{ height: 32, borderRadius: 999 }} />
              ) : (
                <ChipRow>
                  <FilterChip
                    label="Todas"
                    active={filters.storeId === null}
                    onPress={() => filters.setStore(null)}
                  />
                  {[...(storesQuery.data ?? [])]
                    .sort((a, b) => a.name.localeCompare(b.name))
                    .map((store) => (
                      <FilterChip
                        key={store.id}
                        label={store.name}
                        active={filters.storeId === store.id}
                        onPress={() =>
                          filters.setStore(filters.storeId === store.id ? null : store.id)
                        }
                      />
                    ))}
                </ChipRow>
              )}
            </View>

            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'baseline',
              }}>
              <Text style={{ fontFamily: AppFonts.sans400, fontSize: 13, color: colors.textSecondary }}>
                {resultsLabel}
              </Text>
              {hasFilters ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={filters.clear}
                  style={({ pressed }) => (pressed ? { opacity: 0.7 } : null)}>
                  <Text
                    style={{
                      fontFamily: AppFonts.sans500,
                      fontSize: 13,
                      color: colors.primary,
                    }}>
                    Limpiar filtros
                  </Text>
                </Pressable>
              ) : null}
            </View>

            {items.length === 0 ? (
              hasFilters ? (
                <EmptyState message="Ninguna compra coincide con estos filtros." />
              ) : (
                <View style={{ gap: 12, alignItems: 'flex-start' }}>
                  <EmptyState message="Aún no hay compras registradas." />
                  <AppButton
                    variant="primary"
                    label="Registrar la primera compra"
                    onPress={() => router.push('/purchases/new')}
                    style={{ alignSelf: 'stretch' }}
                  />
                </View>
              )
            ) : (
              <View style={{ gap: 8 }}>
                {items.map((item) => (
                  <PurchaseCard key={item.product.id} item={item} />
                ))}
              </View>
            )}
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
    gap: 14,
  },
  title: {
    fontFamily: AppFonts.display700,
    fontSize: 34,
    lineHeight: 36,
    letterSpacing: -0.68,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1,
  },
});
