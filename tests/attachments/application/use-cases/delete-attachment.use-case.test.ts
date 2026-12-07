import type { AttachmentRepository } from '../../../../src/attachments/domain/repositories/attachment.repository';
import { DeleteAttachmentUseCase } from '../../../../src/attachments/application/use-cases/delete-attachment.use-case';

/** Doble de `AttachmentRepository`: solo importa `delete`. */
function createAttachmentRepositoryDouble(): {
  repository: AttachmentRepository;
  findById: jest.Mock;
  delete: jest.Mock;
} {
  const findById = jest.fn();
  const remove = jest.fn().mockResolvedValue(undefined);
  const repository: AttachmentRepository = {
    findById,
    findAll: jest.fn(),
    findByOwner: jest.fn(),
    save: jest.fn(),
    delete: remove,
  };
  return { repository, findById, delete: remove };
}

describe('DeleteAttachmentUseCase', () => {
  test('ejecuta delete directamente con el identificador, sin consulta previa de existencia', async () => {
    const { repository, findById, delete: remove } =
      createAttachmentRepositoryDouble();
    const useCase = new DeleteAttachmentUseCase({ attachmentRepository: repository });

    await expect(
      useCase.execute('attachment-factura-taladro'),
    ).resolves.toBeUndefined();

    expect(remove).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith('attachment-factura-taladro');
    expect(findById).not.toHaveBeenCalled();
  });

  test('es idempotente: termina sin error con un identificador que no existe', async () => {
    const { repository, delete: remove } =
      createAttachmentRepositoryDouble();
    const useCase = new DeleteAttachmentUseCase({ attachmentRepository: repository });

    await expect(useCase.execute('attachment-inexistente')).resolves.toBeUndefined();

    expect(remove).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith('attachment-inexistente');
  });

  test('propaga sin envolver el error del repositorio al borrar', async () => {
    const { repository, delete: remove } =
      createAttachmentRepositoryDouble();
    const failure = new Error('fallo de escritura del almacenamiento');
    remove.mockRejectedValue(failure);
    const useCase = new DeleteAttachmentUseCase({ attachmentRepository: repository });

    await expect(useCase.execute('cualquier-id')).rejects.toBe(failure);
  });
});
