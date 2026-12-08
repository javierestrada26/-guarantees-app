/**
 * Puerto de servicios de dominio: almacenamiento persistente de
 * archivos (SPEC 13).
 *
 * Aísla al dominio y a los casos de uso del mecanismo real que guarda
 * cada recibo fotografiado o elegido: el sistema de archivos de la app
 * en Android e iOS, IndexedDB en web. Las URIs son opacas —`file://` y
 * `web-file://` son detalles del adaptador— y ninguna entidad ni regla
 * de negocio depende de su formato.
 */
export interface StoredFile {
  /** URI interna y persistente del archivo guardado; opaca para el dominio. */
  readonly fileUri: string;
  /** Nombre original del archivo, tal como se muestra al usuario. */
  readonly fileName: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
}

export interface SaveFileInput {
  /** URI de origen de la imagen (cámara o galería); solo la consume el adaptador. */
  readonly sourceUri: string;
  readonly fileName: string;
  readonly mimeType: string;
}

export interface FileStorage {
  /**
   * Copia el archivo de origen al almacenamiento de la app y devuelve
   * su referencia persistente.
   */
  save(input: SaveFileInput): Promise<StoredFile>;
  /**
   * Borra el archivo guardado. Mejor esfuerzo: un fallo nunca revierte
   * una operación de base ya confirmada, solo se informa.
   */
  remove(fileUri: string): Promise<void>;
  /**
   * `false` cuando el archivo ya no existe o apunta a otra plataforma;
   * nunca lanza error.
   */
  exists(fileUri: string): Promise<boolean>;
}
