import { Directory, File, Paths } from 'expo-file-system';

import type {
  FileStorage,
  SaveFileInput,
  StoredFile,
} from '@/attachments/domain/services/file-storage';
import type { IdGenerator } from '@/shared/domain/services/id-generator';

/**
 * `FileStorage` real en Android e iOS (SPEC 13).
 *
 * Cada imagen se copia al directorio de documentos de la app
 * (`Documents/attachments`), que el sistema no limpia en segundo plano:
 * los recibos sobreviven a reinicios y desinstalaciones no ocurren aquí.
 *
 * - El nombre en disco usa un id nuevo, así dos recibos nunca se
 *   sobrescriben; el nombre original se conserva como metadato.
 * - La URI devuelta es la ruta real del archivo copiado.
 * - `exists` responde `false` para URIs de otra plataforma (p. ej. un
 *   respaldo web restaurado en nativo), sin lanzar error.
 */

const ATTACHMENTS_DIRECTORY_NAME = 'attachments';
const FILE_URI_PREFIX = 'file://';

/** Extensión original si la tiene; sin ella el archivo se guarda sin sufijo. */
function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot > 0 ? fileName.slice(dot) : '';
}

export class ExpoFileSystemFileStorage implements FileStorage {
  constructor(private readonly idGenerator: IdGenerator) {}

  async save(input: SaveFileInput): Promise<StoredFile> {
    const attachmentsDirectory = new Directory(
      Paths.document,
      ATTACHMENTS_DIRECTORY_NAME,
    );
    attachmentsDirectory.create({ idempotent: true });

    const destination = new File(
      attachmentsDirectory,
      `${this.idGenerator.generate()}${extensionOf(input.fileName)}`,
    );
    await new File(input.sourceUri).copy(destination);

    // Instancia fresca sobre la ruta copiada: el tamaño se lee del
    // archivo que ya existe en disco, no del objeto previo a la copia.
    const stored = new File(destination.uri);
    return {
      fileUri: stored.uri,
      fileName: input.fileName,
      mimeType: input.mimeType,
      sizeBytes: stored.size,
    };
  }

  async remove(fileUri: string): Promise<void> {
    if (!fileUri.startsWith(FILE_URI_PREFIX)) {
      // URI de otra plataforma o inexistente: nada que borrar aquí.
      return;
    }
    const file = new File(fileUri);
    if (file.exists) {
      file.delete();
    }
  }

  async exists(fileUri: string): Promise<boolean> {
    if (!fileUri.startsWith(FILE_URI_PREFIX)) {
      return false;
    }
    return new File(fileUri).exists;
  }
}

/** Fábrica del adaptador nativo; la usa el composition root. */
export function createFileStorage(idGenerator: IdGenerator): FileStorage {
  return new ExpoFileSystemFileStorage(idGenerator);
}
