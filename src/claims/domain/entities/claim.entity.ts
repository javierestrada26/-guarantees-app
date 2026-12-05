import { DomainValidationError } from '../../../shared/domain/errors/domain.errors';
import { assertIsoDate, type IsoDate } from '../../../shared/domain/value-objects/iso-date.vo';
import {
  getWarrantyStatus,
  type Warranty,
} from '../../../warranties/domain/entities/warranty.entity';

export type ClaimStatus = 'open' | 'in_progress' | 'resolved' | 'rejected';

export interface Claim {
  readonly id: string;
  readonly warrantyId: string;
  readonly issue: string;
  readonly status: ClaimStatus;
  readonly ticketNumber?: string;
  readonly openedAt: IsoDate;
  readonly resolvedAt?: IsoDate;
  readonly resolution?: string;
  readonly updatedAt: IsoDate;
}

/**
 * Datos para abrir una reclamación. Excluye `status` (siempre nace `'open'`)
 * y los campos de cierre (`resolvedAt`, `resolution`), que solo se fijan al
 * pasar a `'resolved'` o `'rejected'` con `updateClaimStatus`.
 */
export type ClaimInput = Omit<Claim, 'status' | 'resolvedAt' | 'resolution'>;

/**
 * Transición de estado de una reclamación.
 *
 * `resolvedAt` es obligatorio cuando `status` es `'resolved'` o
 * `'rejected'`; en los demás estados se ignora (la reclamación queda sin
 * resolución).
 */
export interface ClaimStatusUpdate {
  readonly status: ClaimStatus;
  /** Oblatorio si `status` es 'resolved' o 'rejected'. */
  readonly resolvedAt?: IsoDate;
  /** Descripción del resultado (recortada; '' queda como undefined). */
  readonly resolution?: string;
  readonly updatedAt: IsoDate;
}

/**
 * Normaliza un campo opcional: recorta espacios y convierte las cadenas
 * vacías (o solo espacios) en `undefined`.
 */
function normalizeOptionalString(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

/**
 * Abre una reclamación sobre una garantía.
 *
 * Valida (según `getWarrantyStatus`) que la garantía NO esté `'expired'` en
 * la fecha de apertura (`openedAt`): no se puede reclamar sobre una garantía
 * ya vencida. El umbral `expiringThresholdDays` es el de `Settings` y solo
 * afecta a la distinción entre 'active' y 'expiring'.
 *
 * La reclamación nace con `status: 'open'`, sin `resolvedAt` ni `resolution`.
 */
export function openClaim(
  claim: ClaimInput,
  warranty: Warranty,
  expiringThresholdDays: number,
): Claim {
  assertIsoDate(claim.openedAt, 'openedAt');

  const warrantyStatus = getWarrantyStatus(
    warranty,
    claim.openedAt,
    expiringThresholdDays,
  );
  if (warrantyStatus === 'expired') {
    throw new DomainValidationError(
      `No se puede abrir una reclamación: la garantía '${warranty.id}' está expirada (fin ${warranty.endDate}) en la fecha de apertura.`,
      'warrantyId',
    );
  }

  return {
    ...claim,
    issue: claim.issue.trim(),
    ticketNumber: normalizeOptionalString(claim.ticketNumber),
    status: 'open',
    resolvedAt: undefined,
    resolution: undefined,
  };
}

/**
 * Transiciona el estado de la reclamación (inmutabilidad: devuelve una
 * copia).
 *
 * Regla: los estados `'resolved'` y `'rejected'` EXIGEN `resolvedAt` (fecha
 * ISO válida). Al pasar a `'open'` o `'in_progress'` los campos de cierre
 * (`resolvedAt`, `resolution`) se limpian para mantener la invariante
 * "resuelto ⟺ tiene fecha de resolución".
 */
export function updateClaimStatus(
  claim: Claim,
  update: ClaimStatusUpdate,
): Claim {
  const { status } = update;
  const isFinal = status === 'resolved' || status === 'rejected';

  if (isFinal && update.resolvedAt === undefined) {
    throw new DomainValidationError(
      `Para pasar una reclamación a '${status}' es obligatorio 'resolvedAt'.`,
      'resolvedAt',
    );
  }
  if (update.resolvedAt !== undefined) {
    assertIsoDate(update.resolvedAt, 'resolvedAt');
  }

  return {
    ...claim,
    status,
    resolvedAt: isFinal ? update.resolvedAt : undefined,
    resolution: isFinal ? normalizeOptionalString(update.resolution) : undefined,
    updatedAt: update.updatedAt,
  };
}
