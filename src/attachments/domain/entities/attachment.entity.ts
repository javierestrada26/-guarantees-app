import { DomainValidationError } from '../../../shared/domain/errors/domain.errors';
import type { IsoDate } from '../../../shared/domain/value-objects/iso-date.vo';

/**
 * Tipo de dueño para la asociación polimórfica del adjunto.
 */
export type AttachmentOwner = 'product' | 'warranty' | 'claim';

/**
 * Clase de documento adjunto. Fuente de verdad: página 2 del PDF
 * (reemplaza los literales `"assumed": true` del JSON original).
 */
export type AttachmentKind =
  | 'receipt'
  | 'invoice'
  | 'warranty_card'
  | 'manual'
  | 'photo'
  | 'other';

export interface Attachment {
  readonly id: string;
  readonly ownerType: AttachmentOwner;
  readonly ownerId: string;
  readonly kind: AttachmentKind;
  readonly fileUri: string;
  readonly fileName: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly createdAt: IsoDate;
}

/** Tamaño máximo admitido: 10 MB (10 * 1024 * 1024 bytes). */
export const MAX_ATTACHMENT_SIZE_BYTES = 10_485_760;

/** MIME de imagen con subtipo: cumple `^image\/.+`. */
const IMAGE_MIME_TYPE_PATTERN = /^image\/.+/;

/** MIME de documento PDF. */
const PDF_MIME_TYPE = 'application/pdf';

/** Dueños válidos para la asociación polimórfica. */
const SUPPORTED_ATTACHMENT_OWNERS = ['product', 'warranty', 'claim'] as const;

/**
 * Devuelve `true` si `mimeType` está permitido: cualquier `image/*` (con
 * subtipo) o `application/pdf`. Se espera MIME en minúsculas, como lo
 * reportan los módulos de archivo de Expo.
 */
export function isAllowedAttachmentMimeType(mimeType: string): boolean {
  return IMAGE_MIME_TYPE_PATTERN.test(mimeType) || mimeType === PDF_MIME_TYPE;
}

/**
 * Factoría de `Attachment`. Valida:
 * - `ownerType` es uno de los dueños soportados y `ownerId` no está vacío.
 * - `sizeBytes` es un entero mayor que 0 y no supera
 *   `MAX_ATTACHMENT_SIZE_BYTES` (10 MB).
 * - `mimeType` está permitido (`image/*` o `application/pdf`).
 *
 * `fileUri` y `fileName` se conservan tal cual: son valores del sistema de
 * archivos, no texto libre del usuario, y recortarlos podría alterarlos.
 */
export function createAttachment(attachment: Attachment): Attachment {
  const { ownerType, ownerId, sizeBytes, mimeType } = attachment;

  if (!SUPPORTED_ATTACHMENT_OWNERS.includes(ownerType)) {
    throw new DomainValidationError(
      `'ownerType' debe ser uno de: ${SUPPORTED_ATTACHMENT_OWNERS.join(', ')}; se recibió '${ownerType}'.`,
      'ownerType',
    );
  }

  const trimmedOwnerId = ownerId.trim();
  if (trimmedOwnerId.length === 0) {
    throw new DomainValidationError("'ownerId' no puede estar vacío.", 'ownerId');
  }

  if (!Number.isInteger(sizeBytes) || sizeBytes <= 0) {
    throw new DomainValidationError(
      `'sizeBytes' debe ser un entero mayor que 0, se recibió ${sizeBytes}.`,
      'sizeBytes',
    );
  }

  if (sizeBytes > MAX_ATTACHMENT_SIZE_BYTES) {
    throw new DomainValidationError(
      `'sizeBytes' (${sizeBytes}) supera el máximo de ${MAX_ATTACHMENT_SIZE_BYTES} bytes (10 MB).`,
      'sizeBytes',
    );
  }

  if (!isAllowedAttachmentMimeType(mimeType)) {
    throw new DomainValidationError(
      `'mimeType' no permitido: '${mimeType}'. Solo se admite image/* o application/pdf.`,
      'mimeType',
    );
  }

  return { ...attachment, ownerId: trimmedOwnerId };
}
