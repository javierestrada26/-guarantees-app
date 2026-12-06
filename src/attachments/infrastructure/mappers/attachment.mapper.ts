import {
  createAttachment,
  type Attachment,
  type AttachmentKind,
  type AttachmentOwner,
} from '../../domain/entities/attachment.entity';

/**
 * Fila de la tabla `attachments` tal como se almacena en SQLite.
 *
 * Las columnas usan `snake_case`; el dominio conserva su `camelCase`.
 * `created_at` se persiste como `TEXT` `YYYY-MM-DD` sin cambiar su formato.
 */
export interface AttachmentRow {
  readonly id: string;
  readonly owner_type: AttachmentOwner;
  readonly owner_id: string;
  readonly kind: AttachmentKind;
  readonly file_uri: string;
  readonly file_name: string;
  readonly mime_type: string;
  readonly size_bytes: number;
  readonly created_at: string;
}

/**
 * Convierte una fila de `attachments` en una entidad de dominio.
 *
 * La rehidratación pasa por `createAttachment`, que valida las invariantes
 * en runtime y normaliza `ownerId`. Si la fila está corrupta, el
 * `DomainValidationError` de la factoría se propaga sin envolver.
 */
export function toAttachment(row: AttachmentRow): Attachment {
  return createAttachment({
    id: row.id,
    ownerType: row.owner_type,
    ownerId: row.owner_id,
    kind: row.kind,
    fileUri: row.file_uri,
    fileName: row.file_name,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    createdAt: row.created_at,
  });
}

/** Convierte una entidad de dominio en una fila de `attachments`. */
export function toAttachmentRow(attachment: Attachment): AttachmentRow {
  return {
    id: attachment.id,
    owner_type: attachment.ownerType,
    owner_id: attachment.ownerId,
    kind: attachment.kind,
    file_uri: attachment.fileUri,
    file_name: attachment.fileName,
    mime_type: attachment.mimeType,
    size_bytes: attachment.sizeBytes,
    created_at: attachment.createdAt,
  };
}
