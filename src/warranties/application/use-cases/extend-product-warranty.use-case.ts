import {
  createWarranty,
  type Warranty,
  type WarrantyType,
} from '../../domain/entities/warranty.entity';
import type { WarrantyRepository } from '../../domain/repositories/warranty.repository';
import type { ProductRepository } from '../../../products/domain/repositories/product.repository';
import type { StoreRepository } from '../../../stores/domain/repositories/store.repository';
import type { Clock } from '../../../shared/domain/services/clock';
import type { IdGenerator } from '../../../shared/domain/services/id-generator';
import type { TransactionManager } from '../../../shared/application/ports/transaction-manager';
import {
  ConflictError,
  NotFoundError,
} from '../../../shared/application/errors/application.errors';
import { DomainValidationError } from '../../../shared/domain/errors/domain.errors';

/** Tipos de extensión admitidos por la hoja de extensión (SPEC 11). */
export type ExtendWarrantyKind = Extract<WarrantyType, 'store' | 'extended'>;

/** Datos de la extensión de garantía (SPEC 11). */
export interface ExtendWarrantyInput {
  readonly productId: string;
  readonly kind: ExtendWarrantyKind;
  readonly months: number;
  /** Obligatorio para `kind: 'extended'`. */
  readonly provider?: string;
}

/**
 * Extiende la cobertura de una compra con meses extra (`store`) o una
 * segunda póliza (`extended`) (SPEC 11).
 *
 * Reglas:
 * - Lanza `NotFoundError` si el producto no existe.
 * - Calcula `startDate` como el final de la última garantía existente.
 * - Para `kind: 'extended'` exige proveedor (`DomainValidationError`) y no
 *   permite más de una póliza (`ConflictError`).
 * - Para `kind: 'store'`, el proveedor por defecto es el nombre de la
 *   tienda de la compra (o `'Tienda'` si no tiene).
 * - Ejecuta el guardado dentro de `TransactionManager.runInTransaction`.
 * - `createWarranty` valida los meses (1–240) y que el arranque no sea
 *   anterior a la compra; el rango 1–60 de la hoja es validación de la
 *   presentación, no de este caso de uso.
 * - Un producto sin garantías previas es un conflicto de estado: la
 *   extensión siempre parte de una cobertura existente.
 */
/** Dependencias de `ExtendProductWarrantyUseCase`. */
export interface ExtendProductWarrantyUseCaseDependencies {
  readonly productRepository: ProductRepository;
  readonly warrantyRepository: WarrantyRepository;
  readonly storeRepository: StoreRepository;
  readonly clock: Clock;
  readonly idGenerator: IdGenerator;
  readonly transactionManager: TransactionManager;
}

export class ExtendProductWarrantyUseCase {
  private readonly productRepository: ProductRepository;
  private readonly warrantyRepository: WarrantyRepository;
  private readonly storeRepository: StoreRepository;
  private readonly clock: Clock;
  private readonly idGenerator: IdGenerator;
  private readonly transactionManager: TransactionManager;

  constructor({
    productRepository,
    warrantyRepository,
    storeRepository,
    clock,
    idGenerator,
    transactionManager,
  }: ExtendProductWarrantyUseCaseDependencies) {
    this.productRepository = productRepository;
    this.warrantyRepository = warrantyRepository;
    this.storeRepository = storeRepository;
    this.clock = clock;
    this.idGenerator = idGenerator;
    this.transactionManager = transactionManager;
  }

  async execute(input: ExtendWarrantyInput): Promise<Warranty> {
    return this.transactionManager.runInTransaction(async () => {
      const product = await this.productRepository.findById(input.productId);
      if (product === null) {
        throw new NotFoundError('Product', input.productId);
      }

      const existing = await this.warrantyRepository.findByProductId(input.productId);
      if (existing.length === 0) {
        throw new ConflictError('El producto no tiene garantías que extender.');
      }

      let provider: string;
      if (input.kind === 'extended') {
        const given = input.provider?.trim();
        if (given === undefined || given.length === 0) {
          throw new DomainValidationError(
            'Indica la aseguradora o tienda de la segunda póliza.',
            'provider',
          );
        }
        if (existing.some((warranty) => warranty.type === 'extended')) {
          throw new ConflictError('Solo se permite una segunda póliza por compra.');
        }
        provider = given;
      } else {
        // Meses extra de la tienda: el proveedor natural es la propia tienda.
        const store =
          product.storeId !== undefined
            ? await this.storeRepository.findById(product.storeId)
            : null;
        provider = store?.name ?? 'Tienda';
      }

      const last = existing.reduce((latest, current) =>
        current.endDate > latest.endDate ? current : latest,
      );
      const today = this.clock.today();

      const warranty = createWarranty(
        {
          id: this.idGenerator.generate(),
          productId: input.productId,
          type: input.kind,
          provider,
          startDate: last.endDate,
          durationMonths: input.months,
          isArchived: false,
          createdAt: today,
          updatedAt: today,
        },
        product.purchaseDate,
      );

      await this.warrantyRepository.save(warranty);
      return warranty;
    });
  }
}
