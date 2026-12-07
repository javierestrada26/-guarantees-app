import type { Product } from '../../domain/entities/product.entity';
import type { Category } from '../../../categories/domain/entities/category.entity';
import type { Store } from '../../../stores/domain/entities/store.entity';
import {
  getWarrantyStatus,
  type Warranty,
  type WarrantyStatus,
} from '../../../warranties/domain/entities/warranty.entity';
import type { ProductRepository } from '../../domain/repositories/product.repository';
import type { CategoryRepository } from '../../../categories/domain/repositories/category.repository';
import type { StoreRepository } from '../../../stores/domain/repositories/store.repository';
import type { WarrantyRepository } from '../../../warranties/domain/repositories/warranty.repository';
import type { SettingsRepository } from '../../../settings/domain/repositories/settings.repository';
import type { Clock } from '../../../shared/domain/services/clock';
import { daysBetween } from '../../../shared/domain/value-objects/iso-date.vo';

/** Filtros del listado de compras (SPEC 11). */
export interface PurchaseItemFilters {
  /** Texto libre: coincide contra producto o tienda, sin distinguir mayúsculas. */
  readonly query?: string;
  readonly categoryId?: string;
  readonly storeId?: string;
  readonly status?: WarrantyStatus | 'all';
}

/** Fila del listado: la compra con su contexto y su estado derivado. */
export interface PurchaseItem {
  readonly product: Product;
  readonly store: Store | null;
  readonly category: Category;
  /** Última garantía de la cadena (la que fija el vencimiento de la compra). */
  readonly warranty: Warranty;
  readonly status: WarrantyStatus;
  /** Días desde hoy hasta `warranty.endDate` (negativos si ya venció). */
  readonly daysLeft: number;
}

/**
 * Lista las compras con su tienda, categoría, garantía vigente y estado
 * derivado (SPEC 11).
 *
 * Reglas:
 * - Filtra por texto (producto o tienda, sin mayúsculas), categoría, tienda
 *   y estado calculado.
 * - La garantía que representa cada compra es la de `endDate` mayor.
 * - El estado se calcula con `getWarrantyStatus` usando
 *   `Settings.expiringThresholdDays` y la fecha de `Clock`.
 * - Ordena primero las no vencidas y después por días restantes
 *   ascendente (las vencidas quedan al final, de la más reciente a la más
 *   antigua).
 * - Los productos sin garantía no aparecen: una compra siempre se registra
 *   con garantía base, y el agregado se borra completo.
 * - Los productos con categoría irresoluble se omiten a título defensivo
 *   (el dominio impide categorías en uso).
 */
/** Dependencias de `ListPurchaseItemsUseCase`. */
export interface ListPurchaseItemsUseCaseDependencies {
  readonly productRepository: ProductRepository;
  readonly categoryRepository: CategoryRepository;
  readonly storeRepository: StoreRepository;
  readonly warrantyRepository: WarrantyRepository;
  readonly settingsRepository: SettingsRepository;
  readonly clock: Clock;
}

export class ListPurchaseItemsUseCase {
  private readonly productRepository: ProductRepository;
  private readonly categoryRepository: CategoryRepository;
  private readonly storeRepository: StoreRepository;
  private readonly warrantyRepository: WarrantyRepository;
  private readonly settingsRepository: SettingsRepository;
  private readonly clock: Clock;

  constructor({
    productRepository,
    categoryRepository,
    storeRepository,
    warrantyRepository,
    settingsRepository,
    clock,
  }: ListPurchaseItemsUseCaseDependencies) {
    this.productRepository = productRepository;
    this.categoryRepository = categoryRepository;
    this.storeRepository = storeRepository;
    this.warrantyRepository = warrantyRepository;
    this.settingsRepository = settingsRepository;
    this.clock = clock;
  }

  async execute(filters: PurchaseItemFilters = {}): Promise<readonly PurchaseItem[]> {
    const today = this.clock.today();
    const settings = await this.settingsRepository.get();

    const [products, categories, stores, warranties] = await Promise.all([
      this.productRepository.findAll(),
      this.categoryRepository.findAll(),
      this.storeRepository.findAll(),
      this.warrantyRepository.findAll(),
    ]);
    const categoryById = new Map(categories.map((category) => [category.id, category]));
    const storeById = new Map(stores.map((store) => [store.id, store]));

    const warrantiesByProduct = new Map<string, Warranty[]>();
    for (const warranty of warranties) {
      const chain = warrantiesByProduct.get(warranty.productId) ?? [];
      chain.push(warranty);
      warrantiesByProduct.set(warranty.productId, chain);
    }

    const query = filters.query?.trim().toLowerCase();

    const items: PurchaseItem[] = [];
    for (const product of products) {
      const chain = warrantiesByProduct.get(product.id);
      if (chain === undefined || chain.length === 0) {
        continue;
      }
      const category = categoryById.get(product.categoryId);
      if (category === undefined) {
        continue;
      }

      const warranty = chain.reduce((latest, current) =>
        current.endDate > latest.endDate ? current : latest,
      );
      const status = getWarrantyStatus(warranty, today, settings.expiringThresholdDays);

      if (filters.categoryId !== undefined && product.categoryId !== filters.categoryId) {
        continue;
      }
      if (filters.storeId !== undefined && product.storeId !== filters.storeId) {
        continue;
      }
      if (filters.status !== undefined && filters.status !== 'all' && status !== filters.status) {
        continue;
      }
      const store = product.storeId !== undefined ? storeById.get(product.storeId) : undefined;
      if (query !== undefined && query !== '') {
        const haystack = `${product.name} ${store?.name ?? ''}`.toLowerCase();
        if (!haystack.includes(query)) {
          continue;
        }
      }

      items.push({
        product,
        store: store ?? null,
        category,
        warranty,
        status,
        daysLeft: daysBetween(today, warranty.endDate),
      });
    }

    // No vencidas primero; dentro de cada grupo, días restantes ascendente.
    items.sort(
      (a, b) =>
        Number(a.status === 'expired') - Number(b.status === 'expired') || a.daysLeft - b.daysLeft,
    );

    return items;
  }
}
