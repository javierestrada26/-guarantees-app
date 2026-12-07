import { createWarranty, type Warranty } from '../../domain/entities/warranty.entity';
import type { WarrantyRepository } from '../../domain/repositories/warranty.repository';
import type { ProductRepository } from '../../../products/domain/repositories/product.repository';
import type { Clock } from '../../../shared/domain/services/clock';
import type { IdGenerator } from '../../../shared/domain/services/id-generator';
import { NotFoundError } from '../../../shared/application/errors/application.errors';

/**
 * Datos de una garantía nueva. El llamador no controla `id`, `endDate`
 * (derivado), `isArchived`, `createdAt` ni `updatedAt`: los fija el caso
 * de uso con sus puertos y sus reglas.
 */
export type CreateWarrantyInput = Omit<
  Warranty,
  'id' | 'endDate' | 'isArchived' | 'createdAt' | 'updatedAt'
>;

/**
 * Crea una garantía.
 *
 * - Comprueba que el producto existe mediante `ProductRepository` y lanza
 *   `NotFoundError` si no: sin producto no hay fecha de compra contra la
 *   que validar `startDate`, y no se genera identidad ni fechas.
 * - Genera `id` con `IdGenerator`; `createdAt` y `updatedAt` proceden de
 *   la misma llamada a `Clock.today()`.
 * - Fija siempre `isArchived = false`: el archivado es una acción
 *   posterior explícita, no un dato controlable en la creación.
 * - Construye y valida la entidad con `createWarranty` usando la fecha de
 *   compra del producto (`endDate` lo deriva la factoría); sus
 *   `DomainValidationError` se propagan sin envolver y en ese caso no se
 *   ejecuta `save`.
 * - Devuelve la entidad construida (el repositorio persiste con
 *   `save(entity): Promise<void>`, no se relee).
 */
/** Dependencias de `CreateWarrantyUseCase`. */
export interface CreateWarrantyUseCaseDependencies {
  readonly warrantyRepository: WarrantyRepository;
  readonly productRepository: ProductRepository;
  readonly clock: Clock;
  readonly idGenerator: IdGenerator;
}

export class CreateWarrantyUseCase {
  private readonly warrantyRepository: WarrantyRepository;
  private readonly productRepository: ProductRepository;
  private readonly clock: Clock;
  private readonly idGenerator: IdGenerator;

  constructor({
    warrantyRepository,
    productRepository,
    clock,
    idGenerator,
  }: CreateWarrantyUseCaseDependencies) {
    this.warrantyRepository = warrantyRepository;
    this.productRepository = productRepository;
    this.clock = clock;
    this.idGenerator = idGenerator;
  }

  async execute(input: CreateWarrantyInput): Promise<Warranty> {
    const product = await this.productRepository.findById(input.productId);
    if (product === null) {
      throw new NotFoundError('Product', input.productId);
    }

    const id = this.idGenerator.generate();
    const today = this.clock.today();
    const warranty = createWarranty(
      {
        ...input,
        id,
        isArchived: false,
        createdAt: today,
        updatedAt: today,
      },
      product.purchaseDate,
    );

    await this.warrantyRepository.save(warranty);
    return warranty;
  }
}
