import type { TransactionManager } from '../../application/ports/transaction-manager';
import type { DemoDatabase, DemoSnapshot } from './demo-database';

/**
 * Adaptador en memoria del puerto `TransactionManager` (SPEC 11).
 *
 * La atomicidad se implementa con instantáneos del `DemoDatabase`: si la
 * operación falla, se restaura el instantáneo previo y se revierten TODAS
 * las escrituras (creaciones, actualizaciones y borrados) de todas las
 * colecciones y de la fila de ajustes.
 *
 * Anidado/concurrente: la primera llamada define la unidad atómica y las
 * llamadas que ocurren dentro de ella (un caso de uso orquestador que
 * invoca a otro transaccional, por ejemplo) se ejecutan dentro de esa
 * misma unidad, sin puntos de guardado intermedios.
 */
export class InMemoryTransactionManager implements TransactionManager {
  private readonly database: DemoDatabase;
  private depth = 0;

  constructor(database: DemoDatabase) {
    this.database = database;
  }

  async runInTransaction<T>(operation: () => Promise<T>): Promise<T> {
    if (this.depth > 0) {
      return operation();
    }

    const snapshot: DemoSnapshot = this.database.snapshot();
    this.depth = 1;
    try {
      return await operation();
    } catch (error) {
      this.database.restore(snapshot);
      // El puerto exige propagar el error original sin envolverlo.
      throw error;
    } finally {
      this.depth = 0;
    }
  }
}
