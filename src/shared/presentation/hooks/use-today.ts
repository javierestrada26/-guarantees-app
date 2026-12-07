import type { IsoDate } from '@/shared/domain/value-objects/iso-date.vo';

import { useDependencies } from '@/shared/presentation/providers/dependencies';

/**
 * «Hoy» según el reloj inyectado (la demo fija 2026-11-19, SPEC 11).
 * Determinista: nunca usa la fecha real del dispositivo en la demo.
 */
export function useToday(): IsoDate {
  const { clock } = useDependencies();
  return clock.today();
}
