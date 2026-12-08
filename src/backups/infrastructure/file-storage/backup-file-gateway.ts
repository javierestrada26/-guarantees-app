import { File, Paths } from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';

import type { BackupDocumentV1 } from '@/backups/application/use-cases/create-backup.use-case';
import type { BackupFileGateway } from '@/backups/application/ports/backup-file-gateway';
import {
  backupFileName,
  serializeBackupDocument,
} from './backup-file-format';

/**
 * `BackupFileGateway` real en Android e iOS (SPEC 13).
 *
 * - Exportar: escribe el JSON (indentación 2) en el caché de la app con
 *   el nombre canónico y lo comparte con `expo-sharing` — el usuario
 *   decide dónde guardarlo. Nada sale del dispositivo sin su acción.
 * - Importar: abre `expo-document-picker` (el archivo se copia al caché
 *   para leerlo con `expo-file-system`) y devuelve el JSON parseado; la
 *   validación canónica es responsabilidad del caso de uso.
 */
export class NativeBackupFileGateway implements BackupFileGateway {
  async save(document: BackupDocumentV1): Promise<void> {
    const fileName = backupFileName(document.exportedAt);
    const file = new File(Paths.cache, fileName);
    await file.write(serializeBackupDocument(document), { encoding: 'utf8' });

    if (!(await Sharing.isAvailableAsync())) {
      throw new Error('Este dispositivo no permite compartir archivos.');
    }
    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/json',
      dialogTitle: fileName,
    });
  }

  async load(): Promise<BackupDocumentV1 | null> {
    const result = await DocumentPicker.getDocumentAsync({
      // JSON con tolerancia de MIME: algunos gestores reportan .json
      // como texto plano u octet-stream. La validación canónica decide.
      type: ['application/json', 'text/plain', 'application/octet-stream'],
      copyToCacheDirectory: true,
    });
    if (result.canceled || result.assets === null || result.assets.length === 0) {
      return null;
    }

    const asset = result.assets[0]!;
    const file = new File(asset.uri);
    const text = await file.text();
    return JSON.parse(text) as BackupDocumentV1;
  }
}

/** Fábrica del adaptador nativo; la usa el composition root. */
export function createBackupFileGateway(): BackupFileGateway {
  return new NativeBackupFileGateway();
}
