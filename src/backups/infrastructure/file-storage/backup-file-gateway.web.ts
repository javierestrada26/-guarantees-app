import type { BackupDocumentV1 } from '@/backups/application/use-cases/create-backup.use-case';
import type { BackupFileGateway } from '@/backups/application/ports/backup-file-gateway';
import {
  backupFileName,
  serializeBackupDocument,
} from './backup-file-format';

/**
 * `BackupFileGateway` web (SPEC 13): descarga y selector de archivos
 * del navegador.
 *
 * - Exportar: descarga el JSON (indentación 2) con el nombre canónico
 *   vía un ancla temporal; sin diálogos nativos.
 * - Importar: abre `<input type="file">`; `null` si el usuario cancela
 *   y rechazo si el JSON es ilegible — el caso de uso traduce ambos.
 */
export class WebBackupFileGateway implements BackupFileGateway {
  async save(backupDocument: BackupDocumentV1): Promise<void> {
    const fileName = backupFileName(backupDocument.exportedAt);
    const blob = new Blob([serializeBackupDocument(backupDocument)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    // La descarga inicia de inmediato; la limpieza es diferida.
    setTimeout(() => {
      URL.revokeObjectURL(url);
      anchor.remove();
    }, 1000);
  }

  async load(): Promise<BackupDocumentV1 | null> {
    return new Promise((resolve, reject) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'application/json,.json';
      input.style.display = 'none';

      input.addEventListener('change', () => {
        const file = input.files?.[0];
        if (file === undefined || file === null) {
          input.remove();
          resolve(null);
          return;
        }
        const reader = new FileReader();
        reader.onerror = () => {
          input.remove();
          reject(new Error('No se pudo leer el archivo seleccionado.'));
        };
        reader.onload = () => {
          input.remove();
          try {
            resolve(JSON.parse(String(reader.result)) as BackupDocumentV1);
          } catch (error) {
            // JSON ilegible: el caso de uso lo traduce.
            reject(error instanceof Error ? error : new Error(String(error)));
          }
        };
        reader.readAsText(file);
      });
      input.addEventListener('cancel', () => {
        input.remove();
        resolve(null);
      });

      document.body.appendChild(input);
      input.click();
    });
  }
}

/** Fábrica del adaptador web; la usa el composition root. */
export function createBackupFileGateway(): BackupFileGateway {
  return new WebBackupFileGateway();
}
