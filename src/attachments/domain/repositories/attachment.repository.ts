import type {
  Attachment,
  AttachmentOwner,
} from "../entities/attachment.entity";

export interface AttachmentRepository {
  findById(id: string): Promise<Attachment | null>;
  findAll(): Promise<readonly Attachment[]>;
  findByOwner(
    ownerType: AttachmentOwner,
    ownerId: string,
  ): Promise<readonly Attachment[]>;
  save(attachment: Attachment): Promise<void>;
  delete(id: string): Promise<void>;
}
