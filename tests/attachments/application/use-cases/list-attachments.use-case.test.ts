import type { Attachment } from '../../../../src/attachments/domain/entities/attachment.entity';
import type { AttachmentRepository } from '../../../../src/attachments/domain/repositories/attachment.repository';
import { ListAttachmentsUseCase } from '../../../../src/attachments/application/use-cases/list-attachments.use-case';

/** Recibo JPEG de un producto. */
function productReceipt(): Attachment {
  return {
    id: 'attachment-factura-taladro',
    ownerType: 'product',
    ownerId: 'product-taladro',
    kind: 'receipt',
    fileUri: 'file:///tmp/factura-taladro.jpg',
    fileName: 'factura-taladro.jpg',
    mimeType: 'image/jpeg',
    sizeBytes: 2048,
    createdAt: '2026-12-01',
  };
}

/** Tarjeta de garantía en PDF de una garantía. */
function warrantyCard(): Attachment {
  return {
    id: 'attachment-garantia-refri',
    ownerType: 'warranty',
    ownerId: 'warranty-refri',
    kind: 'warranty_card',
    fileUri: 'file:///tmp/garantia-refri.pdf',
    fileName: 'garantia-refri.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 512_000,
    createdAt: '2026-12-02',
  };
}

/** Foto PNG de una reclamación. */
function claimPhoto(): Attachment {
  return {
    id: 'attachment-puerta-rota',
    ownerType: 'claim',
    ownerId: 'claim-puerta-rota',
    kind: 'photo',
    fileUri: 'file:///tmp/puerta-rota.png',
    fileName: 'puerta-rota.png',
    mimeType: 'image/png',
    sizeBytes: 1_048_576,
    createdAt: '2026-12-03',
  };
}

/** Doble de `AttachmentRepository`: solo importa el método consultado. */
function createAttachmentRepositoryDouble(): {
  repository: AttachmentRepository;
  findAll: jest.Mock;
} {
  const findAll = jest.fn();
  const repository: AttachmentRepository = {
    findById: jest.fn(),
    findAll,
    findByOwner: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };
  return { repository, findAll };
}

describe('ListAttachmentsUseCase', () => {
  test('devuelve todos los adjuntos directamente del repositorio', async () => {
    const { repository, findAll } = createAttachmentRepositoryDouble();
    const attachments = [productReceipt(), warrantyCard(), claimPhoto()];
    findAll.mockResolvedValue(attachments);
    const useCase = new ListAttachmentsUseCase({ attachmentRepository: repository });

    const result = await useCase.execute();

    expect(findAll).toHaveBeenCalledTimes(1);
    expect(result).toEqual(attachments);
  });

  test('devuelve el array vacío cuando no hay adjuntos', async () => {
    const { repository, findAll } = createAttachmentRepositoryDouble();
    findAll.mockResolvedValue([]);
    const useCase = new ListAttachmentsUseCase({ attachmentRepository: repository });

    await expect(useCase.execute()).resolves.toEqual([]);
    expect(findAll).toHaveBeenCalledTimes(1);
  });

  test('propaga sin envolver el error del repositorio', async () => {
    const { repository, findAll } = createAttachmentRepositoryDouble();
    const failure = new Error('fallo de lectura del almacenamiento');
    findAll.mockRejectedValue(failure);
    const useCase = new ListAttachmentsUseCase({ attachmentRepository: repository });

    await expect(useCase.execute()).rejects.toBe(failure);
  });
});
