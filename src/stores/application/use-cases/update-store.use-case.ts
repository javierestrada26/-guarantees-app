import { updateStore, type Store, type StoreChanges } from '../../domain/entities/store.entity';
import type { StoreRepository } from '../../domain/repositories/store.repository';
import { NotFoundError } from '../../../shared/application/errors/application.errors';

/** Identificador y cambios parciales aplicables a una tienda existente. */
export interface UpdateStoreInput {
  readonly id: string;
  readonly changes: StoreChanges;
}

/**
 * Actualiza una tienda.
 *
 * - Lanza `NotFoundError` si la tienda no existe (comprobación anterior a
 *   cualquier escritura).
 * - Aplica los cambios con `updateStore`, que conserva `id` y `createdAt`
 *   y mantiene la semántica de campos opcionales (omitió conserva; cadena
 *   con contenido establece; cadena vacía BORRA).
 * - La revalidación de `updateStore` produce `DomainValidationError` que se
 *   propagan sin envolver; en ese caso no se ejecuta `save`.
 * - Devuelve la entidad actualizada (el repositorio persiste con
 *   `save(entity): Promise<void>`, no se relee).
 */
/** Dependencias de `UpdateStoreUseCase`. */
export interface UpdateStoreUseCaseDependencies {
  readonly storeRepository: StoreRepository;
}

export class UpdateStoreUseCase {
  private readonly storeRepository: StoreRepository;

  constructor({ storeRepository }: UpdateStoreUseCaseDependencies) {
    this.storeRepository = storeRepository;
  }

  async execute({ id, changes }: UpdateStoreInput): Promise<Store> {
    const existing = await this.storeRepository.findById(id);
    if (existing === null) {
      throw new NotFoundError('Store', id);
    }

    const updated = updateStore(existing, changes);

    await this.storeRepository.save(updated);
    return updated;
  }
}
