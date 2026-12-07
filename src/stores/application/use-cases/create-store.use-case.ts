import { createStore, type Store } from '../../domain/entities/store.entity';
import type { StoreRepository } from '../../domain/repositories/store.repository';
import type { Clock } from '../../../shared/domain/services/clock';
import type { IdGenerator } from '../../../shared/domain/services/id-generator';

/**
 * Datos de una tienda nueva. El llamador no controla `id` ni `createdAt`:
 * los fija el caso de uso con sus puertos.
 */
export type CreateStoreInput = Omit<Store, 'id' | 'createdAt'>;

/**
 * Crea una tienda.
 *
 * - Genera `id` con `IdGenerator` y `createdAt` con `Clock`.
 * - Construye y valida la entidad con `createStore` (incluida la
 *   normalización de campos opcionales); sus `DomainValidationError` se
 *   propagan sin envolver y en ese caso no se ejecuta `save`.
 * - Devuelve la entidad construida (el repositorio persiste con
 *   `save(entity): Promise<void>`, no se relee).
 */
/** Dependencias de `CreateStoreUseCase`. */
export interface CreateStoreUseCaseDependencies {
  readonly storeRepository: StoreRepository;
  readonly clock: Clock;
  readonly idGenerator: IdGenerator;
}

export class CreateStoreUseCase {
  private readonly storeRepository: StoreRepository;
  private readonly clock: Clock;
  private readonly idGenerator: IdGenerator;

  constructor({
    storeRepository,
    clock,
    idGenerator,
  }: CreateStoreUseCaseDependencies) {
    this.storeRepository = storeRepository;
    this.clock = clock;
    this.idGenerator = idGenerator;
  }

  async execute(input: CreateStoreInput): Promise<Store> {
    const store = createStore({
      ...input,
      id: this.idGenerator.generate(),
      createdAt: this.clock.today(),
    });

    await this.storeRepository.save(store);
    return store;
  }
}
