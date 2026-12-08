import type { IsoDate } from '@/shared/domain/value-objects/iso-date.vo';

/**
 * Nombre canónico del respaldo (SPEC 13):
 * `garantias-respaldo-<YYYY-MM-DD>.json`, derivado de `exportedAt`.
 */
export function backupFileName(exportedAt: IsoDate): string {
  return `garantias-respaldo-${exportedAt}.json`;
}

/**
 * Serializa el documento a JSON con indentación 2 (SPEC 13).
 */
export function serializeBackupDocument(
  document: Parameters<typeof JSON.stringify>[0],
): string {
  return JSON.stringify(document, null, 2);
}
