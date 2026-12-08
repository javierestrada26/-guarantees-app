import type { BackupDocumentV1 } from '../use-cases/create-backup.use-case';

/**
 * Puerto de aplicación: lectura/escritura del archivo de respaldo
 * (SPEC 13).
 *
 * Cada plataforma decide el mecanismo —`expo-document-picker` +
 * `expo-sharing` en nativo, selector de archivos y descarga en web— y
 * serializa a JSON con indentación 2 usando el nombre
 * `garantias-respaldo-<YYYY-MM-DD>.json`.
 *
 * El objeto devuelto por `load` NO está validado: el caso de uso lo
 * reconstruye con las factorías canónicas antes de tocar la base.
 */
export interface BackupFileGateway {
  /** Escribe el archivo (compartir en nativo, descargar en web). */
  save(document: BackupDocumentV1): Promise<void>;
  /**
   * Lee el archivo elegido por el usuario; `null` cuando canceló la
   * selección. Un JSON ilegible rechaza la promesa.
   */
  load(): Promise<BackupDocumentV1 | null>;
}
