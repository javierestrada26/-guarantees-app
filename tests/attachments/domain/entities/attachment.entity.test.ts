import {
  createAttachment,
  isAllowedAttachmentMimeType,
  MAX_ATTACHMENT_SIZE_BYTES,
  type Attachment,
  type AttachmentOwner,
} from '../../../../src/attachments/domain/entities/attachment.entity';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';

/** Datos base válidos: foto JPEG de 2048 bytes sobre un producto. */
function validAttachment(): Attachment {
  return {
    id: 'attachment-1',
    ownerType: 'product',
    ownerId: 'product-1',
    kind: 'receipt',
    fileUri: 'file:///tmp/factura-enero.jpg',
    fileName: 'factura-enero.jpg',
    mimeType: 'image/jpeg',
    sizeBytes: 2048,
    createdAt: '2026-12-01',
  };
}

/**
 * Verifica que `build` lanza un `DomainValidationError` con el `field`
 * esperado. Falla de forma clara si no se lanza nada o el campo no coincide.
 */
function expectDomainValidation(field: string, build: () => unknown): void {
  let thrown: unknown;
  let didThrow = false;
  try {
    build();
  } catch (error) {
    didThrow = true;
    thrown = error;
  }

  if (!didThrow) {
    throw new Error(`Se esperaba DomainValidationError con field='${field}'.`);
  }

  expect(thrown).toBeInstanceOf(DomainValidationError);
  expect((thrown as DomainValidationError).field).toBe(field);
}

describe('isAllowedAttachmentMimeType', () => {
  test.each([
    ['image/jpeg', true],
    ['image/png', true],
    ['image/heic', true],
    ['application/pdf', true],
    ['image/', false],
    ['text/plain', false],
    ['IMAGE/JPEG', false],
    ['application/PDF', false],
    ['', false],
  ] as const)("para el MIME '%p' devuelve %p", (mimeType, expected) => {
    expect(isAllowedAttachmentMimeType(mimeType)).toBe(expected);
  });
});

describe('createAttachment', () => {
  test('crea un adjunto válido devolviendo una nueva instancia', () => {
    const input = validAttachment();
    const attachment = createAttachment(input);

    expect(attachment).toEqual(input);
    expect(attachment).not.toBe(input);
  });

  test("recorta 'ownerId'", () => {
    const attachment = createAttachment({
      ...validAttachment(),
      ownerId: '  product-1  ',
    });

    expect(attachment.ownerId).toBe('product-1');
  });

  test('conserva fileUri y fileName tal cual (no se recortan)', () => {
    const attachment = createAttachment({
      ...validAttachment(),
      fileUri: '  file:///tmp/factura enero.jpg  ',
      fileName: '  factura enero.pdf  ',
    });

    expect(attachment.fileUri).toBe('  file:///tmp/factura enero.jpg  ');
    expect(attachment.fileName).toBe('  factura enero.pdf  ');
  });

  test.each(['product', 'warranty', 'claim'] as const)(
    "acepta el dueño permitido '%p'",
    (ownerType) => {
      expect(() =>
        createAttachment({ ...validAttachment(), ownerType }),
      ).not.toThrow();
    },
  );

  test.each(['user', ''] as unknown as AttachmentOwner[])(
    "lanza DomainValidationError si ownerType es '%p'",
    (ownerType) => {
      expectDomainValidation('ownerType', () =>
        createAttachment({ ...validAttachment(), ownerType }),
      );
    },
  );

  test.each(['', '   '])(
    "lanza DomainValidationError si 'ownerId' es '%p'",
    (ownerId) => {
      expectDomainValidation('ownerId', () =>
        createAttachment({ ...validAttachment(), ownerId }),
      );
    },
  );

  test('exporta el tamaño máximo como 10 MB exactos', () => {
    expect(MAX_ATTACHMENT_SIZE_BYTES).toBe(10_485_760);
  });

  test.each([1, MAX_ATTACHMENT_SIZE_BYTES])(
    'acepta el tamaño límite de %p bytes',
    (sizeBytes) => {
      const attachment = createAttachment({ ...validAttachment(), sizeBytes });

      expect(attachment.sizeBytes).toBe(sizeBytes);
    },
  );

  test.each([
    0,
    -1,
    0.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    MAX_ATTACHMENT_SIZE_BYTES + 1,
  ])('lanza DomainValidationError para sizeBytes=%p', (sizeBytes) => {
    expectDomainValidation('sizeBytes', () =>
      createAttachment({ ...validAttachment(), sizeBytes }),
    );
  });

  test.each(['image/jpeg', 'image/png', 'image/heic', 'application/pdf'])(
    "acepta el MIME '%p'",
    (mimeType) => {
      expect(() =>
        createAttachment({ ...validAttachment(), mimeType }),
      ).not.toThrow();
    },
  );

  test.each(['text/plain', 'image/', 'IMAGE/JPEG', ''])(
    "lanza DomainValidationError para el MIME '%p'",
    (mimeType) => {
      expectDomainValidation('mimeType', () =>
        createAttachment({ ...validAttachment(), mimeType }),
      );
    },
  );
});
