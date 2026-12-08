import type { SQLiteDatabase } from 'expo-sqlite';
import type { TransactionManager } from '../../application/ports/transaction-manager';

/**
 * Adaptador SQLite del puerto `TransactionManager` (SPEC 12).
 *
 * La unidad atómica es `db.withTransactionAsync`: BEGIN → operación →
 * COMMIT; si la operación falla, expo-sqlite ejecuta ROLLBACK y
 * propaga el error original sin envolverlo (el puerto lo exige).
 *
 * `withTransactionAsync` descarta el valor de la tarea (su contrato es
 * `() => Promise<void>`), así que el resultado se captura fuera para
 * cumplir con `runInTransaction<T>`.
 *
 * Anidado: la primera llamada define la unidad atómica y las llamadas
 * que ocurren dentro de ella se ejecutan en esa misma transacción, sin
 * `BEGIN` intermedios (SQLite no permite anidar transacciones planas).
 * Misma semántica que el adaptador en memoria de SPEC 11.
 */
export class SQLiteTransactionManager implements TransactionManager {
  private readonly db: SQLiteDatabase;
  private depth = 0;

  constructor(db: SQLiteDatabase) {
    this.db = db;
  }

  async runInTransaction<T>(operation: () => Promise<T>): Promise<T> {
    if (this.depth > 0) {
      return operation();
    }

    this.depth = 1;
    try {
      let result!: T;
      let produced = false;
      await this.db.withTransactionAsync(async () => {
        result = await operation();
        produced = true;
      });
      if (!produced) {
        // Inalcanzable: withTransactionAsync espera a que la tarea
        // termine; se mantiene por seguridad ante dobles defectuosos.
        throw new Error(
          'La operación transaccional terminó sin producir resultado.',
        );
      }
      return result;
    } finally {
      this.depth = 0;
    }
  }
}
