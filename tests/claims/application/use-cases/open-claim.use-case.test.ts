import {
  openClaim,
  type Claim,
} from '../../../../src/claims/domain/entities/claim.entity';
import type { Warranty } from '../../../../src/warranties/domain/entities/warranty.entity';
import type { WarrantyRepository } from '../../../../src/warranties/domain/repositories/warranty.repository';
import type { Settings } from '../../../../src/settings/domain/entities/settings.entity';
import type { ClaimRepository } from '../../../../src/claims/domain/repositories/claim.repository';
import type { SettingsRepository } from '../../../../src/settings/domain/repositories/settings.repository';
import type { Clock } from '../../../../src/shared/domain/services/clock';
import type { IdGenerator } from '../../../../src/shared/domain/services/id-generator';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';
import { NotFoundError } from '../../../../src/shared/application/errors/application.errors';
import {
  OpenClaimUseCase,
  type OpenClaimInput,
} from '../../../../src/claims/application/use-cases/open-claim.use-case';

/** Fecha que devuelve el doble de `Clock`. */
const TODAY = '2026-12-06';

/** Identificador que devuelve el doble de `IdGenerator`. */
const GENERATED_ID = 'claim-broken-chuck-nuevo';

/** Garantía activa en la fecha de apertura. */
function activeWarranty(): Warranty {
  return {
    id: 'warranty-fabricante-taladro',
    productId: 'product-taladro',
    type: 'manufacturer',
    provider: 'Bosch',
    startDate: '2026-11-20',
    durationMonths: 12,
    endDate: '2027-11-20',
    isArchived: false,
    createdAt: '2026-11-20',
    updatedAt: '2026-11-20',
  };
}

/** Garantía vencida antes de la fecha de apertura (fin 2026-12-05). */
function expiredWarranty(): Warranty {
  return {
    ...activeWarranty(),
    startDate: '2026-06-05',
    durationMonths: 6,
    endDate: '2026-12-05',
  };
}

/** Configuración con el umbral indicado. */
function settingsWith(expiringThresholdDays: number): Settings {
  return {
    currency: 'MXN',
    locale: 'es-MX',
    reminderOffsetsDays: [7, 30, 90],
    notificationsEnabled: true,
    theme: 'system',
    expiringThresholdDays,
    defaultWarrantyMonths: 12,
  };
}

/** Entrada válida de apertura. */
function validInput(): OpenClaimInput {
  return {
    warrantyId: 'warranty-fabricante-taladro',
    issue: 'Mandril flojo',
    ticketNumber: 'BOS-114529',
  };
}

/** Dobles de los cinco puertos del caso de uso. */
function createDoubles(): {
  claimRepository: ClaimRepository;
  save: jest.Mock;
  warrantyRepository: WarrantyRepository;
  findWarrantyById: jest.Mock;
  settingsRepository: SettingsRepository;
  getSettings: jest.Mock;
  today: jest.Mock;
  generate: jest.Mock;
  clock: Clock;
  idGenerator: IdGenerator;
} {
  const save = jest.fn().mockResolvedValue(undefined);
  const claimRepository: ClaimRepository = {
    findById: jest.fn(),
    findAll: jest.fn(),
    findByWarrantyId: jest.fn(),
    save,
    delete: jest.fn(),
  };
  const findWarrantyById = jest.fn();
  const warrantyRepository: WarrantyRepository = {
    findById: findWarrantyById,
    findAll: jest.fn(),
    findByProductId: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };
  const getSettings = jest.fn();
  const settingsRepository: SettingsRepository = {
    get: getSettings,
    save: jest.fn(),
  };
  const today = jest.fn().mockReturnValue(TODAY);
  const clock: Clock = { today };
  const generate = jest.fn().mockReturnValue(GENERATED_ID);
  const idGenerator: IdGenerator = { generate };
  return {
    claimRepository,
    save,
    warrantyRepository,
    findWarrantyById,
    settingsRepository,
    getSettings,
    today,
    generate,
    clock,
    idGenerator,
  };
}

describe('OpenClaimUseCase', () => {
  test('abre la reclamación con una sola fecha para openedAt/updatedAt, leyendo el umbral de configuración, y la guarda con status open', async () => {
    const {
      claimRepository,
      save,
      warrantyRepository,
      findWarrantyById,
      settingsRepository,
      getSettings,
      today,
      generate,
      clock,
      idGenerator,
    } = createDoubles();
    findWarrantyById.mockResolvedValue(activeWarranty());
    getSettings.mockResolvedValue(settingsWith(30));
    const useCase = new OpenClaimUseCase({
      claimRepository,
      warrantyRepository,
      settingsRepository,
      clock,
      idGenerator,
    });

    const claim = await useCase.execute(validInput());

    expect(findWarrantyById).toHaveBeenCalledTimes(1);
    expect(findWarrantyById).toHaveBeenCalledWith(
      'warranty-fabricante-taladro',
    );
    // El umbral de Settings se lee para evaluar el estado de la garantía.
    expect(getSettings).toHaveBeenCalledTimes(1);
    expect(generate).toHaveBeenCalledTimes(1);
    expect(today).toHaveBeenCalledTimes(1);

    const expected = openClaim(
      {
        ...validInput(),
        id: GENERATED_ID,
        openedAt: TODAY,
        updatedAt: TODAY,
      },
      activeWarranty(),
      30,
    );
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(expected);
    expect(claim).toEqual(expected);
    expect(claim.status).toBe('open');
    expect(claim.openedAt).toBe(TODAY);
    expect(claim.updatedAt).toBe(TODAY);
    expect(claim.resolvedAt).toBeUndefined();
    expect(claim.resolution).toBeUndefined();
  });

  test('lanza NotFoundError y no consulta configuración ni genera identidad cuando la garantía no existe', async () => {
    const {
      claimRepository,
      save,
      warrantyRepository,
      findWarrantyById,
      settingsRepository,
      getSettings,
      today,
      generate,
      clock,
      idGenerator,
    } = createDoubles();
    findWarrantyById.mockResolvedValue(null);
    const useCase = new OpenClaimUseCase({
      claimRepository,
      warrantyRepository,
      settingsRepository,
      clock,
      idGenerator,
    });

    let thrown: unknown;
    try {
      await useCase.execute(validInput());
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(NotFoundError);
    expect((thrown as NotFoundError).entity).toBe('Warranty');
    expect((thrown as NotFoundError).id).toBe('warranty-fabricante-taladro');
    expect(getSettings).not.toHaveBeenCalled();
    expect(generate).not.toHaveBeenCalled();
    expect(today).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  test('propaga el DomainValidationError sobre una garantía expirada sin ejecutar save', async () => {
    const {
      claimRepository,
      save,
      warrantyRepository,
      findWarrantyById,
      settingsRepository,
      getSettings,
      clock,
      idGenerator,
    } = createDoubles();
    findWarrantyById.mockResolvedValue(expiredWarranty());
    getSettings.mockResolvedValue(settingsWith(30));
    const useCase = new OpenClaimUseCase({
      claimRepository,
      warrantyRepository,
      settingsRepository,
      clock,
      idGenerator,
    });

    let thrown: unknown;
    try {
      await useCase.execute(validInput());
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(DomainValidationError);
    expect((thrown as DomainValidationError).field).toBe('warrantyId');
    // El umbral se leyó antes de validar el estado de la garantía.
    expect(getSettings).toHaveBeenCalledTimes(1);
    expect(save).not.toHaveBeenCalled();
  });

  test('propaga sin envolver el error del repositorio al guardar', async () => {
    const {
      claimRepository,
      save,
      warrantyRepository,
      findWarrantyById,
      settingsRepository,
      getSettings,
      clock,
      idGenerator,
    } = createDoubles();
    findWarrantyById.mockResolvedValue(activeWarranty());
    getSettings.mockResolvedValue(settingsWith(30));
    const failure = new Error('fallo de escritura del almacenamiento');
    save.mockRejectedValue(failure);
    const useCase = new OpenClaimUseCase({
      claimRepository,
      warrantyRepository,
      settingsRepository,
      clock,
      idGenerator,
    });

    await expect(useCase.execute(validInput())).rejects.toBe(failure);
    expect(save).toHaveBeenCalledTimes(1);
  });
});
