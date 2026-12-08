import type { ProductRepository } from '@/products/domain/repositories/product.repository';
import type { StoreRepository } from '@/stores/domain/repositories/store.repository';
import type { WarrantyRepository } from '../../domain/repositories/warranty.repository';
import type { AttachmentRepository } from '@/attachments/domain/repositories/attachment.repository';
import type { SettingsRepository } from '@/settings/domain/repositories/settings.repository';
import type { Clock } from '@/shared/domain/services/clock';
import type { IsoDate } from '@/shared/domain/value-objects/iso-date.vo';
import type { Money } from '@/shared/domain/value-objects/money.vo';
import {
  getWarrantyStatus,
  type Warranty,
  type WarrantyStatus,
} from '../../domain/entities/warranty.entity';
import { NotFoundError } from '@/shared/application/errors/application.errors';

/**
 * Documento de reclamación (SPEC 13): HTML autocontenido listo para
 * imprimir o compartir. No incluye imágenes físicas: del recibo solo se
 * muestra el nombre del anexo.
 */
export interface ClaimDocument {
  readonly fileName: string;
  readonly html: string;
  readonly generatedAt: IsoDate;
}

/** Dependencias de `GenerateClaimDocumentUseCase`. */
export interface GenerateClaimDocumentUseCaseDependencies {
  readonly productRepository: ProductRepository;
  readonly storeRepository: StoreRepository;
  readonly warrantyRepository: WarrantyRepository;
  readonly attachmentRepository: AttachmentRepository;
  readonly settingsRepository: SettingsRepository;
  readonly clock: Clock;
}

/** Etiquetas de estado del documento (mismo copy que la hoja). */
const STATUS_LABELS: Record<WarrantyStatus, string> = {
  active: 'Vigente',
  expiring: 'Por vencer',
  expired: 'Vencida',
};

/** Abreviaturas de mes del prototipo: `19 nov 2026`. */
const SHORT_MONTHS = [
  'ene', 'feb', 'mar', 'abr', 'may', 'jun',
  'jul', 'ago', 'sep', 'oct', 'nov', 'dic',
] as const;

/** Prefijo y locale por moneda, igual que la tabla de SPEC 11. */
const CURRENCY_FORMAT: Record<
  Money['currency'],
  { readonly prefix: string; readonly locale: string }
> = {
  CLP: { prefix: '$', locale: 'es-CL' },
  USD: { prefix: 'US$', locale: 'en-US' },
  EUR: { prefix: '€', locale: 'es-ES' },
  MXN: { prefix: 'MX$', locale: 'es-MX' },
  COP: { prefix: 'CO$', locale: 'es-CO' },
  ARS: { prefix: 'AR$', locale: 'es-AR' },
  PEN: { prefix: 'S/', locale: 'es-PE' },
};

function formatDate(date: IsoDate): string {
  const [year, month, day] = date.split('-');
  return `${Number(day)} ${SHORT_MONTHS[Number(month) - 1]!} ${year}`;
}

function formatMoney(money: Money): string {
  const { prefix, locale } = CURRENCY_FORMAT[money.currency];
  const amount = Math.round(money.amountCents / 100);
  return `${prefix}${amount.toLocaleString(locale)}`;
}

/** Escapa texto para incrustarlo con seguridad en el HTML. */
function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * Genera el documento de reclamación de una compra (SPEC 13).
 *
 * Reglas:
 * - Lanza `NotFoundError` si el producto no existe.
 * - Incluye producto, tienda, fecha de compra, precio, fin de garantía
 *   con su estado, cobertura total (todas las garantías sumadas) y el
 *   nombre del adjunto de recibo si existe.
 * - Del recibo solo se nombra el archivo: sin imágenes físicas.
 * - El HTML es autocontenido (CSS inline) y replica la jerarquía visual
 *   de la hoja del prototipo: papel blanco, cabecera con regla, filas
 *   monoespaciadas etiqueta/valor y pie de anexo.
 * - La entrega (compartir/impresión) es responsabilidad del puerto
 *   `ClaimDocumentRenderer`, no de este caso de uso.
 */
export class GenerateClaimDocumentUseCase {
  private readonly productRepository: ProductRepository;
  private readonly storeRepository: StoreRepository;
  private readonly warrantyRepository: WarrantyRepository;
  private readonly attachmentRepository: AttachmentRepository;
  private readonly settingsRepository: SettingsRepository;
  private readonly clock: Clock;

  constructor({
    productRepository,
    storeRepository,
    warrantyRepository,
    attachmentRepository,
    settingsRepository,
    clock,
  }: GenerateClaimDocumentUseCaseDependencies) {
    this.productRepository = productRepository;
    this.storeRepository = storeRepository;
    this.warrantyRepository = warrantyRepository;
    this.attachmentRepository = attachmentRepository;
    this.settingsRepository = settingsRepository;
    this.clock = clock;
  }

  async execute(productId: string): Promise<ClaimDocument> {
    const today = this.clock.today();
    const settings = await this.settingsRepository.get();

    const product = await this.productRepository.findById(productId);
    if (product === null) {
      throw new NotFoundError('Product', productId);
    }

    // La tienda es opcional en el dominio.
    const store =
      product.storeId !== undefined
        ? await this.storeRepository.findById(product.storeId)
        : null;

    // Cobertura total: todas las garantías de la compra, en orden.
    const warranties = await this.warrantyRepository.findByProductId(productId);
    const lastWarranty: Warranty | undefined = warranties[warranties.length - 1];
    const status: WarrantyStatus | null =
      lastWarranty !== undefined
        ? getWarrantyStatus(lastWarranty, today, settings.expiringThresholdDays)
        : null;

    // Recibo: solo se nombra el archivo, nunca se incrusta la imagen.
    const attachments = await this.attachmentRepository.findByOwner('product', productId);
    const receipt = attachments.find((attachment) => attachment.kind === 'receipt') ?? null;

    const html = buildClaimDocumentHtml({
      generatedAt: formatDate(today),
      product: escapeHtml(product.name),
      store: store !== null ? escapeHtml(store.name) : 'Sin tienda',
      purchaseDate: formatDate(product.purchaseDate),
      price: product.purchasePrice !== undefined ? formatMoney(product.purchasePrice) : '—',
      warrantyUntil:
        lastWarranty !== undefined
          ? `${formatDate(lastWarranty.endDate)} (${STATUS_LABELS[status!]})`
          : '—',
      coverage:
        warranties.length > 0
          ? warranties.map((warranty) => `${warranty.durationMonths}m`).join(' + ')
          : '—',
      annex: receipt !== null ? `Anexo: ${escapeHtml(receipt.fileName)}` : 'Sin recibo adjunto',
    });

    return {
      fileName: `garantia-${product.id}.pdf`,
      html,
      generatedAt: today,
    };
  }
}

/**
 * HTML autocontenido con la jerarquía visual de la hoja del prototipo:
 * papel blanco, cabecera «Solicitud de garantía» con fecha y regla
 * gruesa, filas etiqueta/valor en monoespaciada y pie de anexo con la
 * miniatura en recuerdo del recibo (solo el nombre: sin imágenes).
 */
function buildClaimDocumentHtml(content: {
  readonly generatedAt: string;
  readonly product: string;
  readonly store: string;
  readonly purchaseDate: string;
  readonly price: string;
  readonly warrantyUntil: string;
  readonly coverage: string;
  readonly annex: string;
}): string {
  const row = (label: string, value: string): string =>
    `<div class="row"><span class="label">${label}</span><span class="value">${value}</span></div>`;

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>Solicitud de garantía</title>
<style>
  body { margin: 0; padding: 24px; background: #FFFFFF; color: #1B1A17;
         font-family: 'Geist Mono', 'Courier New', monospace; }
  .paper { max-width: 420px; margin: 0 auto; }
  .document-header { display: flex; justify-content: space-between; align-items: baseline;
                     border-bottom: 2px solid #1B1A17; padding-bottom: 8px; }
  .document-title { font-size: 15px; font-weight: 700; }
  .document-date { font-size: 9px; }
  .rows { margin-top: 12px; display: flex; flex-direction: column; gap: 5px; }
  .row { display: flex; gap: 14px; font-size: 10.5px; }
  .row .label { width: 92px; color: #6E6A60; }
  .row .value { flex: 1; }
  .annex { margin-top: 12px; padding-top: 10px; border-top: 1px solid #EEEEEE;
           display: flex; gap: 10px; align-items: flex-end;
           font-size: 9px; color: #6E6A60; }
  .annex-box { width: 54px; height: 72px; border: 1px solid #E5E2DA; background: #F7F5EF; }
</style>
</head>
<body>
  <div class="paper">
    <div class="document-header">
      <span class="document-title">Solicitud de garantía</span>
      <span class="document-date">${content.generatedAt}</span>
    </div>
    <div class="rows">
      ${row('Producto', content.product)}
      ${row('Tienda', content.store)}
      ${row('Fecha compra', content.purchaseDate)}
      ${row('Precio', content.price)}
      ${row('Garantía hasta', content.warrantyUntil)}
      ${row('Cobertura', content.coverage)}
    </div>
    <div class="annex">
      <div class="annex-box"></div>
      <span>${content.annex}</span>
    </div>
  </div>
</body>
</html>`;
}
