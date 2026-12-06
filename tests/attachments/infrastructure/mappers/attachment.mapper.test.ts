import {
  MAX_ATTACHMENT_SIZE_BYTES,
  type Attachment,
  type AttachmentOwner,
} from '../../../../src/attachments/domain/entities/attachment.entity';
import {
  toAttachment,
  toAttachmentRow,
  type AttachmentRow,
} from '../../../../src/attachments/infrastructure/mappers/attachment.mapper';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';

/** Fila de un comprobante PDF con todas las columnas de la tabla. */
function fullRow(): AttachmentRow {
  return {
    id: 'attachment-1',
    owner_type: 'product',
    owner_id: 'product-1',
    kind: 'receipt',
    file_uri: 'file:///documents/receipt.pdf',
    file_name: 'receipt.pdf',
    mime_type: 'application/pdf',
    size_bytes: 204800,
    created_at: '2026-12-01',
  };
}

/** Fila de una fotografía asociada a una garantía. */
function imageRow(): AttachmentRow {
  return {
    id: 'attachment-2',
    owner_type: 'warranty',
    owner_id: 'warranty-1',
    kind: 'photo',
    file_uri: 'file:///photos/warranty.jpg',
    file_name: 'warranty.jpg',
    mime_type: 'image/jpeg',
    size_bytes: 1024,
    created_at: '2026-12-02',
  };
}

const fullAttachment: Attachment = {
  id: 'attachment-1',
  ownerType: 'product',
  ownerId: 'product-1',
  kind: 'receipt',
  fileUri: 'file:///documents/receipt.pdf',
  fileName: 'receipt.pdf',
  mimeType: 'application/pdf',
  sizeBytes: 204800,
  createdAt: '2026-12-01',
};

const imageAttachment: Attachment = {
  id: 'attachment-2',
  ownerType: 'warranty',
  ownerId: 'warranty-1',
  kind: 'photo',
  fileUri: 'file:///photos/warranty.jpg',
  fileName: 'warranty.jpg',
  mimeType: 'image/jpeg',
  sizeBytes: 1024,
  createdAt: '2026-12-02',
};

function catchMapperError(row: AttachmentRow): unknown {
  try {
    toAttachment(row);
  } catch (error) {
    return error;
  }
  throw new Error('Se esperaba que la rehidratación rechazara la fila.');
}

describe('toAttachment', () => {
  test('convierte todas las columnas snake_case en una entidad camelCase', () => {
    expect(toAttachment(fullRow())).toEqual(fullAttachment);
  });

  test('rehidrata mediante la factoría y normaliza ownerId', () => {
    const attachment = toAttachment({
      ...fullRow(),
      owner_id: '  product-1  ',
    });

    expect(attachment.ownerId).toBe('product-1');
  });

  test.each([
    [
      'dueño no soportado',
      { ...fullRow(), owner_type: 'legacy' as AttachmentOwner },
      'ownerType',
    ],
    ['dueño vacío', { ...fullRow(), owner_id: '   ' }, 'ownerId'],
    ['tamaño cero', { ...fullRow(), size_bytes: 0 }, 'sizeBytes'],
    [
      'tamaño superior al máximo',
      { ...fullRow(), size_bytes: MAX_ATTACHMENT_SIZE_BYTES + 1 },
      'sizeBytes',
    ],
    ['MIME no permitido', { ...fullRow(), mime_type: 'image/' }, 'mimeType'],
  ] as Array<[string, AttachmentRow, string]>)(
    'propaga DomainValidationError de la factoría con %s',
    (_kind, row, field) => {
      const error = catchMapperError(row);

      expect(error).toBeInstanceOf(DomainValidationError);
      expect((error as DomainValidationError).field).toBe(field);
    },
  );
});

describe('toAttachmentRow', () => {
  test('convierte la entidad en las columnas exactas de attachments', () => {
    expect(toAttachmentRow(fullAttachment)).toEqual(fullRow());
  });

  test('conserva createdAt en created_at sin añadir campos derivados', () => {
    const row = toAttachmentRow(imageAttachment);

    expect(row).toEqual(imageRow());
    expect(row.created_at).toBe(imageAttachment.createdAt);
    expect(Object.keys(row)).toHaveLength(9);
  });
});

describe('recorrido bidireccional', () => {
  test.each([
    ['PDF', fullRow()],
    ['imagen', imageRow()],
  ] as Array<[string, AttachmentRow]>)(
    'conserva la fila original en fila → adjunto → fila (%s)',
    (_kind, row) => {
      expect(toAttachmentRow(toAttachment(row))).toEqual(row);
    },
  );

  test.each([
    ['PDF', fullAttachment],
    ['imagen', imageAttachment],
  ] as Array<[string, Attachment]>)(
    'conserva el adjunto original en adjunto → fila → adjunto (%s)',
    (_kind, attachment) => {
      expect(toAttachment(toAttachmentRow(attachment))).toEqual(attachment);
    },
  );
});
