import type { IsoDate } from '@/shared/domain/value-objects/iso-date.vo';

import { useDependencies } from '@/shared/presentation/providers/dependencies';

/**
 * «Hoy» según el reloj inyectado (SPEC 12: la fecha del dispositivo).
 */
export function useToday(): IsoDate {
  const { clock } = useDependencies();
  return clock.today();
}
