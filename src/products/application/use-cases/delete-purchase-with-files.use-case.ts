import type { ProductRepository } from '../../domain/repositories/product.repository';
import type { WarrantyRepository } from '../../../warranties/domain/repositories/warranty.repository';
import type { ClaimRepository } from '../../../claims/domain/repositories/claim.repository';
import type { AttachmentRepository } from '../../../attachments/domain/repositories/attachment.repository';
import type { FileStorage } from '../../../attachments/domain/services/file-storage';
import type { DeleteProductUseCase } from './delete-product.use-case';

/**
 * Resultado de eliminar una compra con sus archivos (SPEC 13).
 */
export interface DeletePurchaseResult {
  /** `false` cuando la compra no existía: nada que borrar. */
  readonly deleted: boolean;
  /**
   * Archivos físicos que no pudieron borrarse. Un fallo de archivo NUNCA
   * revierte el borrado en base: el conteo permite informarlo sin
   * mentir sobre la eliminación.
   */
  readonly failedFiles: number;
}

/** Dependencias de `DeletePurchaseWithFilesUseCase`. */
export interface DeletePurchaseWithFilesUseCaseDependencies {
  readonly productRepository: ProductRepository;
  readonly warrantyRepository: WarrantyRepository;
  readonly claimRepository: ClaimRepository;
  readonly attachmentRepository: AttachmentRepository;
  /** Puerto de almacenamiento: borra los archivos tras el commit. */
  readonly fileStorage: FileStorage;
  /** Borro transaccional del agregado completo (SPEC 12). */
  readonly deleteProduct: Pick<DeleteProductUseCase, 'execute'>;
}

/**
 * Elimina una compra con sus archivos físicos (SPEC 13).
 *
 * Estrategia de compensación —base primero, archivos después—: los
 * sistemas de archivos no participan en transacciones SQLite y un
 * rollback de base no puede recuperar un archivo ya borrado.
 *
 * - Recolecta las URIs de TODOS los adjuntos del agregado (producto,
 *   garantías y reclamaciones) ANTES de borrar sus filas: después del
 *   borrado ya no serían consultables.
 * - Ejecuta `DeleteProductUseCase`, que borra el agregado completo
 *   dentro de una transacción.
 * - DESPUÉS del commit, borra cada archivo como mejor esfuerzo: un
 *   fallo cuenta en `failedFiles` y no revierte ni interrumpe.
 * - Una compra inexistente no lanza: devuelve `deleted: false` sin
 *   tocar archivos.
 * - Los errores de la fase transaccional se propagan sin envolver.
 */
export class DeletePurchaseWithFilesUseCase {
  private readonly productRepository: ProductRepository;
  private readonly warrantyRepository: WarrantyRepository;
  private readonly claimRepository: ClaimRepository;
  private readonly attachmentRepository: AttachmentRepository;
  private readonly fileStorage: FileStorage;
  private readonly deleteProduct: Pick<DeleteProductUseCase, 'execute'>;

  constructor({
    productRepository,
    warrantyRepository,
    claimRepository,
    attachmentRepository,
    fileStorage,
    deleteProduct,
  }: DeletePurchaseWithFilesUseCaseDependencies) {
    this.productRepository = productRepository;
    this.warrantyRepository = warrantyRepository;
    this.claimRepository = claimRepository;
    this.attachmentRepository = attachmentRepository;
    this.fileStorage = fileStorage;
    this.deleteProduct = deleteProduct;
  }

  async execute(productId: string): Promise<DeletePurchaseResult> {
    const product = await this.productRepository.findById(productId);
    if (product === null) {
      return { deleted: false, failedFiles: 0 };
    }

    // Las URIs se recolectan antes: tras el borrado transaccional ya no
    // habría filas que consultar.
    const fileUris = await this.collectAttachmentFileUris(productId);

    // (1) Base transaccional: el borrado completo del agregado.
    await this.deleteProduct.execute(productId);

    // (2) Archivos después del commit: mejor esfuerzo con conteo.
    let failedFiles = 0;
    for (const fileUri of fileUris) {
      try {
        await this.fileStorage.remove(fileUri);
      } catch {
        failedFiles += 1;
      }
    }

    return { deleted: true, failedFiles };
  }

  /** URIs de los adjuntos del producto, sus garantías y sus reclamaciones. */
  private async collectAttachmentFileUris(productId: string): Promise<readonly string[]> {
    const fileUris: string[] = [];

    const collect = async (
      ownerType: 'product' | 'warranty' | 'claim',
      ownerId: string,
    ): Promise<void> => {
      const attachments = await this.attachmentRepository.findByOwner(ownerType, ownerId);
      for (const attachment of attachments) {
        fileUris.push(attachment.fileUri);
      }
    };

    await collect('product', productId);

    const warranties = await this.warrantyRepository.findByProductId(productId);
    for (const warranty of warranties) {
      await collect('warranty', warranty.id);
      const claims = await this.claimRepository.findByWarrantyId(warranty.id);
      for (const claim of claims) {
        await collect('claim', claim.id);
      }
    }

    return fileUris;
  }
}
