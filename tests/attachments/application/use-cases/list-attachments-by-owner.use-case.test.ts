import type { Attachment } from '../../../../src/attachments/domain/entities/attachment.entity';
import type { AttachmentRepository } from '../../../../src/attachments/domain/repositories/attachment.repository';
import { ListAttachmentsByOwnerUseCase } from '../../../../src/attachments/application/use-cases/list-attachments-by-owner.use-case';

/** Adjunto del dueño consultado (garantía). */
function warrantyAttachment(): Attachment {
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

/** Doble de `AttachmentRepository`: solo importa el método consultado. */
function createAttachmentRepositoryDouble(): {
  repository: AttachmentRepository;
  findByOwner: jest.Mock;
} {
  const findByOwner = jest.fn();
  const repository: AttachmentRepository = {
    findById: jest.fn(),
    findAll: jest.fn(),
    findByOwner,
    save: jest.fn(),
    delete: jest.fn(),
  };
  return { repository, findByOwner };
}

describe('ListAttachmentsByOwnerUseCase', () => {
  test('devuelve los adjuntos del dueño directamente del repositorio', async () => {
    const { repository, findByOwner } = createAttachmentRepositoryDouble();
    const attachments = [warrantyAttachment()];
    findByOwner.mockResolvedValue(attachments);
    const useCase = new ListAttachmentsByOwnerUseCase({ attachmentRepository: repository });

    const result = await useCase.execute('warranty', 'warranty-refri');

    expect(findByOwner).toHaveBeenCalledTimes(1);
    expect(findByOwner).toHaveBeenCalledWith('warranty', 'warranty-refri');
    expect(result).toEqual(attachments);
  });

  test('devuelve el array vacío sin comprobar si el dueño existe', async () => {
    const { repository, findByOwner } = createAttachmentRepositoryDouble();
    findByOwner.mockResolvedValue([]);
    const useCase = new ListAttachmentsByOwnerUseCase({ attachmentRepository: repository });

    await expect(
      useCase.execute('claim', 'claim-inexistente'),
    ).resolves.toEqual([]);
    expect(findByOwner).toHaveBeenCalledWith('claim', 'claim-inexistente');
  });

  test('propaga sin envolver el error del repositorio', async () => {
    const { repository, findByOwner } = createAttachmentRepositoryDouble();
    const failure = new Error('fallo de lectura del almacenamiento');
    findByOwner.mockRejectedValue(failure);
    const useCase = new ListAttachmentsByOwnerUseCase({ attachmentRepository: repository });

    await expect(useCase.execute('product', 'cualquier-id')).rejects.toBe(
      failure,
    );
  });
});
