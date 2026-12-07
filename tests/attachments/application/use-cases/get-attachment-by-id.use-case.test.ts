import type { Attachment } from '../../../../src/attachments/domain/entities/attachment.entity';
import type { AttachmentRepository } from '../../../../src/attachments/domain/repositories/attachment.repository';
import { GetAttachmentByIdUseCase } from '../../../../src/attachments/application/use-cases/get-attachment-by-id.use-case';

/** Adjunto válido, como lo rehidrataría el repositorio. */
function existingAttachment(): Attachment {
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

/** Doble de `AttachmentRepository`: solo importan los métodos consultados. */
function createAttachmentRepositoryDouble(): {
  repository: AttachmentRepository;
  findById: jest.Mock;
} {
  const findById = jest.fn();
  const repository: AttachmentRepository = {
    findById,
    findAll: jest.fn(),
    findByOwner: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };
  return { repository, findById };
}

describe('GetAttachmentByIdUseCase', () => {
  test('devuelve el adjunto encontrado por el repositorio', async () => {
    const { repository, findById } = createAttachmentRepositoryDouble();
    const attachment = existingAttachment();
    findById.mockResolvedValue(attachment);
    const useCase = new GetAttachmentByIdUseCase({ attachmentRepository: repository });

    const found = await useCase.execute('attachment-factura-taladro');

    expect(findById).toHaveBeenCalledTimes(1);
    expect(findById).toHaveBeenCalledWith('attachment-factura-taladro');
    expect(found).toEqual(attachment);
  });

  test('devuelve null cuando el adjunto no existe', async () => {
    const { repository, findById } = createAttachmentRepositoryDouble();
    findById.mockResolvedValue(null);
    const useCase = new GetAttachmentByIdUseCase({ attachmentRepository: repository });

    await expect(useCase.execute('attachment-inexistente')).resolves.toBeNull();
    expect(findById).toHaveBeenCalledWith('attachment-inexistente');
  });

  test('propaga sin envolver el error del repositorio', async () => {
    const { repository, findById } = createAttachmentRepositoryDouble();
    const failure = new Error('fallo de lectura del almacenamiento');
    findById.mockRejectedValue(failure);
    const useCase = new GetAttachmentByIdUseCase({ attachmentRepository: repository });

    await expect(useCase.execute('cualquier-id')).rejects.toBe(failure);
  });
});
