import type { Store } from '../../domain/entities/store.entity';
import type { StoreRepository } from '../../domain/repositories/store.repository';

/** Dependencias de `GetStoreByIdUseCase`. */
export interface GetStoreByIdUseCaseDependencies {
  readonly storeRepository: StoreRepository;
}

/**
 * Consulta la tienda con el identificador indicado.
 *
 * La ausencia es un estado normal de una consulta: se representa con
 * `null`, no con `NotFoundError` (ese error es de los comandos, que no
 * pueden continuar sin su entidad). Devuelve directamente el resultado del
 * repositorio, sin validaciones adicionales.
 */
export class GetStoreByIdUseCase {
  private readonly storeRepository: StoreRepository;

  constructor({ storeRepository }: GetStoreByIdUseCaseDependencies) {
    this.storeRepository = storeRepository;
  }

  async execute(id: string): Promise<Store | null> {
    return this.storeRepository.findById(id);
  }
}
