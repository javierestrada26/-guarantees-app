import type { Store } from '../../domain/entities/store.entity';
import type { StoreRepository } from '../../domain/repositories/store.repository';

/** Dependencias de `ListStoresUseCase`. */
export interface ListStoresUseCaseDependencies {
  readonly storeRepository: StoreRepository;
}

/**
 * Lista todas las tiendas.
 *
 * Devuelve el resultado del repositorio tal cual: no añade ordenamiento,
 * filtros ni paginación (fuera del alcance de esta spec).
 */
export class ListStoresUseCase {
  private readonly storeRepository: StoreRepository;

  constructor({ storeRepository }: ListStoresUseCaseDependencies) {
    this.storeRepository = storeRepository;
  }

  async execute(): Promise<readonly Store[]> {
    return this.storeRepository.findAll();
  }
}
