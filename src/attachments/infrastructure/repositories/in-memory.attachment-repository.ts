import type {
  Attachment,
  AttachmentOwner,
} from '../../domain/entities/attachment.entity';
import type { AttachmentRepository } from '../../domain/repositories/attachment.repository';
import type { DemoDatabase } from '../../../shared/infrastructure/demo/demo-database';

/**
 * Implementación en memoria de `AttachmentRepository` (SPEC 11).
 *
 * Respaldada por la colección `'attachments'` de `DemoDatabase`.
 * `findByOwner` filtra por la asociación polimórfica completa
 * (`ownerType` + `ownerId`), igual que la consulta SQLite.
 */
export class InMemoryAttachmentRepository implements AttachmentRepository {
  private readonly database: DemoDatabase;

  constructor(database: DemoDatabase) {
    this.database = database;
  }

  async findById(id: string): Promise<Attachment | null> {
    return this.database.collection<Attachment>('attachments').get(id) ?? null;
  }

  async findAll(): Promise<readonly Attachment[]> {
    return Array.from(this.database.collection<Attachment>('attachments').values());
  }

  async findByOwner(
    ownerType: AttachmentOwner,
    ownerId: string,
  ): Promise<readonly Attachment[]> {
    return (await this.findAll()).filter(
      (attachment) => attachment.ownerType === ownerType && attachment.ownerId === ownerId,
    );
  }

  async save(attachment: Attachment): Promise<void> {
    this.database.collection<Attachment>('attachments').set(attachment.id, attachment);
  }

  async delete(id: string): Promise<void> {
    this.database.collection<Attachment>('attachments').delete(id);
  }
}
