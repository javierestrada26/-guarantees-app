import type { SQLiteDatabase } from 'expo-sqlite';
import type {
  Attachment,
  AttachmentOwner,
} from '../../domain/entities/attachment.entity';
import type { AttachmentRepository } from '../../domain/repositories/attachment.repository';
import {
  toAttachment,
  toAttachmentRow,
  type AttachmentRow,
} from '../mappers/attachment.mapper';

const SELECT_BY_ID = 'SELECT * FROM attachments WHERE id = ?;';

const SELECT_ALL = 'SELECT * FROM attachments;';

const SELECT_BY_OWNER =
  'SELECT * FROM attachments WHERE owner_type = ? AND owner_id = ?;';

/**
 * Upsert por conflicto de `id`. La rama `DO UPDATE` renueva el dueño, el
 * tipo y los metadatos del archivo, pero no incluye `id` ni `created_at`:
 * una fila existente conserva su fecha de creación original.
 */
const UPSERT_ATTACHMENT = `
INSERT INTO attachments (id, owner_type, owner_id, kind, file_uri, file_name, mime_type, size_bytes, created_at)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(id) DO UPDATE SET
  owner_type = excluded.owner_type,
  owner_id = excluded.owner_id,
  kind = excluded.kind,
  file_uri = excluded.file_uri,
  file_name = excluded.file_name,
  mime_type = excluded.mime_type,
  size_bytes = excluded.size_bytes;
`;

const DELETE_BY_ID = 'DELETE FROM attachments WHERE id = ?;';

/**
 * Implementación SQLite de `AttachmentRepository`.
 *
 * - Recibe la conexión `SQLiteDatabase` por constructor y puede probarse
 *   con dobles, sin dependencias de React ni estado global.
 * - `findByOwner` consulta las dos columnas de la asociación polimórfica
 *   con parámetros y se apoya en `attachments_owner_type_owner_id_idx`.
 * - Todas las consultas con valores externos usan parámetros, nunca
 *   interpolación.
 * - Los errores de SQLite y de `createAttachment` llegan al llamador sin
 *   envolver ni valores de fallback.
 */
export class SQLiteAttachmentRepository implements AttachmentRepository {
  private readonly db: SQLiteDatabase;

  constructor(db: SQLiteDatabase) {
    this.db = db;
  }

  async findById(id: string): Promise<Attachment | null> {
    const row = await this.db.getFirstAsync<AttachmentRow>(SELECT_BY_ID, [id]);
    return row === null ? null : toAttachment(row);
  }

  async findAll(): Promise<readonly Attachment[]> {
    const rows = await this.db.getAllAsync<AttachmentRow>(SELECT_ALL);
    return rows.map(toAttachment);
  }

  async findByOwner(
    ownerType: AttachmentOwner,
    ownerId: string,
  ): Promise<readonly Attachment[]> {
    const rows = await this.db.getAllAsync<AttachmentRow>(SELECT_BY_OWNER, [
      ownerType,
      ownerId,
    ]);
    return rows.map(toAttachment);
  }

  async save(attachment: Attachment): Promise<void> {
    const row = toAttachmentRow(attachment);
    await this.db.runAsync(UPSERT_ATTACHMENT, [
      row.id,
      row.owner_type,
      row.owner_id,
      row.kind,
      row.file_uri,
      row.file_name,
      row.mime_type,
      row.size_bytes,
      row.created_at,
    ]);
  }

  async delete(id: string): Promise<void> {
    await this.db.runAsync(DELETE_BY_ID, [id]);
  }
}
