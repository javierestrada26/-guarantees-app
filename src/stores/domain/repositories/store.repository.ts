import type { Store } from "../entities/store.entity";

export interface StoreRepository {
  findById(id: string): Promise<Store | null>;
  findAll(): Promise<readonly Store[]>;
  save(store: Store): Promise<void>;
  delete(id: string): Promise<void>;
}
