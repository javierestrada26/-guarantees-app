/**
 * Puerto de aplicación: coordina la atomicidad de una operación.
 *
 * Expresa una necesidad de la capa de aplicación (ej. el borrado en cascada
 * del agregado de producto debe ser todo-o-nada), no una invariante de una
 * entidad de dominio. Su adaptador concreto (transacción SQLite) se inyecta
 * en el composition root y los repositorios participantes deben compartir la
 * misma transacción.
 */
export interface TransactionManager {
  /**
   * Ejecuta `operation` como una unidad atómica: o se completan todas sus
   * escrituras, o ninguna queda aplicada.
   *
   * Los errores de la propia operación se propagan al llamador sin
   * envolverlos; el gestor solo decide el commit o el rollback.
   */
  runInTransaction<T>(operation: () => Promise<T>): Promise<T>;
}
