import {
  createAttachment,
  type Attachment,
} from '../../../../src/attachments/domain/entities/attachment.entity';
import type { AttachmentRepository } from '../../../../src/attachments/domain/repositories/attachment.repository';
import { InMemoryAttachmentRepository } from '../../../../src/attachments/infrastructure/repositories/in-memory.attachment-repository';
import { DemoDatabase } from '../../../../src/shared/infrastructure/demo/demo-database';

function attachment(
  id: string,
  ownerType: Attachment['ownerType'],
  ownerId: string,
): Attachment {
  return createAttachment({
    id,
    ownerType,
    ownerId,
    kind: 'receipt',
    fileUri: `demo://receipts/${ownerId}.jpg`,
    fileName: `recibo-${ownerId}.jpg`,
    mimeType: 'image/jpeg',
    sizeBytes: 204800,
    createdAt: '2026-12-01',
  });
}

function createRepository(): { database: DemoDatabase; repository: AttachmentRepository } {
  const database = new DemoDatabase();
  const repository: AttachmentRepository = new InMemoryAttachmentRepository(database);
  return { database, repository };
}

describe('InMemoryAttachmentRepository', () => {
  test('findById devuelve el adjunto guardado y null si no existe', async () => {
    const { repository } = createRepository();
    const receipt = attachment('attachment-1', 'product', 'product-tv');
    await repository.save(receipt);

    expect(await repository.findById('attachment-1')).toEqual(receipt);
    expect(await repository.findById('attachment-x')).toBeNull();
  });

  test('findAll conserva el orden de inserción', async () => {
    const { repository } = createRepository();
    const first = attachment('attachment-1', 'product', 'product-tv');
    const second = attachment('attachment-2', 'warranty', 'warranty-1');
    await repository.save(first);
    await repository.save(second);

    expect(await repository.findAll()).toEqual([first, second]);
  });

  test('findByOwner filtra por la asociación completa (tipo E id)', async () => {
    const { repository } = createRepository();
    await repository.save(attachment('attachment-1', 'product', 'product-tv'));
    await repository.save(attachment('attachment-2', 'product', 'product-horno'));
    await repository.save(attachment('attachment-3', 'warranty', 'warranty-1'));

    const found = await repository.findByOwner('product', 'product-horno');

    expect(found.map((a) => a.id)).toEqual(['attachment-2']);
    // El mismo id bajo otro dueño no aparece.
    expect(await repository.findByOwner('claim', 'product-horno')).toEqual([]);
  });

  test('save inserta y actualiza por id (upsert)', async () => {
    const { repository } = createRepository();
    await repository.save(attachment('attachment-1', 'product', 'product-tv'));
    const updated = attachment('attachment-1', 'warranty', 'warranty-1');
    await repository.save(updated);

    expect(await repository.findAll()).toEqual([updated]);
  });

  test('delete borra por id y no falla si no existe', async () => {
    const { repository } = createRepository();
    await repository.save(attachment('attachment-1', 'product', 'product-tv'));

    await expect(repository.delete('attachment-x')).resolves.toBeUndefined();
    await repository.delete('attachment-1');

    expect(await repository.findAll()).toEqual([]);
  });
});
