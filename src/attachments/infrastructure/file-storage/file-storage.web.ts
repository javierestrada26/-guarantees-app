import type {
  FileStorage,
  SaveFileInput,
  StoredFile,
} from '@/attachments/domain/services/file-storage';
import type { IdGenerator } from '@/shared/domain/services/id-generator';

/**
 * `FileStorage` real en web (SPEC 13): guarda el Blob en IndexedDB y
 * devuelve una URI interna `web-file://<id>`.
 *
 * - Los Blob URLs (`blob:`) son temporales: mueren con la pestaña. Por
 *   eso el binario vive dentro de IndexedDB y la URI persistente solo
 *   referencia su clave.
 * - `exists` responde `false` para URIs de otra plataforma (p. ej. un
 *   respaldo nativo restaurado en web) y cuando el almacenamiento no
 *   está accesible (navegación privada); nunca lanza error.
 * - `save` sí propaga los fallos del almacenamiento: la UI decide cómo
 *   degradarse (continuar sin recibo), nunca pierde la compra.
 */

const DATABASE_NAME = 'mis-garantias-files';
const DATABASE_VERSION = 1;
const FILES_STORE = 'files';
const WEB_FILE_URI_PREFIX = 'web-file://';

/** Registro persistido: el Blob viaja completo dentro de IndexedDB. */
interface StoredFileRecord {
  readonly id: string;
  readonly fileName: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly blob: Blob;
  readonly createdAt: number;
}

function idFromWebFileUri(fileUri: string): string | null {
  if (!fileUri.startsWith(WEB_FILE_URI_PREFIX)) {
    return null;
  }
  const id = fileUri.slice(WEB_FILE_URI_PREFIX.length);
  return id.length > 0 ? id : null;
}

function openFileDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB no está disponible en este navegador.'));
      return;
    }
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(FILES_STORE)) {
        database.createObjectStore(FILES_STORE, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('No se pudo abrir el almacenamiento de archivos.'));
    request.onblocked = () =>
      reject(new Error('El almacenamiento de archivos está bloqueado por otra pestaña.'));
  });
}

/** Abre una transacción, ejecuta la operación y cierra la conexión siempre. */
async function withFilesStore<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await openFileDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(FILES_STORE, mode);
      const request = operation(transaction.objectStore(FILES_STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

async function fetchBlob(sourceUri: string): Promise<Blob> {
  const response = await fetch(sourceUri);
  if (!response.ok) {
    throw new Error(`No se pudo leer el archivo de origen (HTTP ${response.status}).`);
  }
  return response.blob();
}

export class WebIndexedDbFileStorage implements FileStorage {
  constructor(private readonly idGenerator: IdGenerator) {}

  async save(input: SaveFileInput): Promise<StoredFile> {
    const blob = await fetchBlob(input.sourceUri);
    const record: StoredFileRecord = {
      id: this.idGenerator.generate(),
      fileName: input.fileName,
      mimeType: input.mimeType,
      sizeBytes: blob.size,
      blob,
      createdAt: Date.now(),
    };
    await withFilesStore('readwrite', (store) => store.put(record));
    return {
      fileUri: `${WEB_FILE_URI_PREFIX}${record.id}`,
      fileName: record.fileName,
      mimeType: record.mimeType,
      sizeBytes: record.sizeBytes,
    };
  }

  async remove(fileUri: string): Promise<void> {
    const id = idFromWebFileUri(fileUri);
    if (id === null) {
      // URI de otra plataforma o vacía: nada que borrar aquí.
      return;
    }
    // Borrar una clave ausente resuelve sin error: borrado idempotente.
    await withFilesStore('readwrite', (store) => store.delete(id));
  }

  async exists(fileUri: string): Promise<boolean> {
    const id = idFromWebFileUri(fileUri);
    if (id === null) {
      return false;
    }
    try {
      const record = await withFilesStore<StoredFileRecord | undefined>(
        'readonly',
        (store) => store.get(id) as IDBRequest<StoredFileRecord | undefined>,
      );
      return record !== undefined;
    } catch {
      // Almacenamiento inaccesible: el archivo no está disponible.
      return false;
    }
  }
}

/** Fábrica del adaptador web; la usa el composition root. */
export function createFileStorage(idGenerator: IdGenerator): FileStorage {
  return new WebIndexedDbFileStorage(idGenerator);
}
