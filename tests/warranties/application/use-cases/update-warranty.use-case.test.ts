import {
  updateWarranty,
  type Warranty,
  type WarrantyChanges,
} from '../../../../src/warranties/domain/entities/warranty.entity';
import type { Product } from '../../../../src/products/domain/entities/product.entity';
import type { WarrantyRepository } from '../../../../src/warranties/domain/repositories/warranty.repository';
import type { ProductRepository } from '../../../../src/products/domain/repositories/product.repository';
import type { Reminder } from '../../../../src/reminders/domain/entities/reminder.entity';
import type { ReminderRepository } from '../../../../src/reminders/domain/repositories/reminder.repository';
import type { Clock } from '../../../../src/shared/domain/services/clock';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';
import {
  ConflictError,
  NotFoundError,
} from '../../../../src/shared/application/errors/application.errors';
import {
  UpdateWarrantyUseCase,
  type UpdateWarrantyInput,
} from '../../../../src/warranties/application/use-cases/update-warranty.use-case';

/** Fecha que devuelve el doble de `Clock`. */
const TODAY = '2026-12-06';

const WARRANTY_ID = 'warranty-fabricante-taladro';

/** Garantía existente, como la rehidrataría el repositorio. */
function existingWarranty(): Warranty {
  return {
    id: WARRANTY_ID,
    productId: 'product-taladro',
    type: 'manufacturer',
    provider: 'Bosch',
    startDate: '2026-11-20',
    durationMonths: 12,
    endDate: '2027-11-20',
    isArchived: false,
    createdAt: '2026-11-01',
    updatedAt: '2026-11-01',
  };
}

/** Producto existente: aporta la fecha de compra para revalidar. */
function existingProduct(): Product {
  return {
    id: 'product-taladro',
    name: 'Taladro percutor',
    brand: 'Bosch',
    categoryId: 'category-user-herramientas',
    storeId: 'store-ferreteria-central',
    purchaseDate: '2026-11-15',
    createdAt: '2026-11-15',
    updatedAt: '2026-11-15',
  };
}

/** Recordatorio de la garantía en el estado indicado. */
function reminderWithStatus(status: Reminder['status']): Reminder {
  return {
    id: `reminder-${status}`,
    warrantyId: WARRANTY_ID,
    offsetDays: 30,
    fireAt: '2027-10-21',
    status,
    createdAt: '2026-11-20',
  };
}

/** Dobles de los cuatro puertos del caso de uso. */
function createDoubles(): {
  warrantyRepository: WarrantyRepository;
  findWarrantyById: jest.Mock;
  save: jest.Mock;
  productRepository: ProductRepository;
  findProductById: jest.Mock;
  reminderRepository: ReminderRepository;
  findByWarrantyId: jest.Mock;
  today: jest.Mock;
  clock: Clock;
} {
  const findWarrantyById = jest.fn();
  const save = jest.fn().mockResolvedValue(undefined);
  const warrantyRepository: WarrantyRepository = {
    findById: findWarrantyById,
    findAll: jest.fn(),
    findByProductId: jest.fn(),
    save,
    delete: jest.fn(),
  };
  const findProductById = jest.fn();
  const productRepository: ProductRepository = {
    findById: findProductById,
    findAll: jest.fn(),
    findByCategoryId: jest.fn(),
    findByStoreId: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };
  const findByWarrantyId = jest.fn();
  const reminderRepository: ReminderRepository = {
    findById: jest.fn(),
    findAll: jest.fn(),
    findByWarrantyId,
    save: jest.fn(),
    delete: jest.fn(),
  };
  const today = jest.fn().mockReturnValue(TODAY);
  const clock: Clock = { today };
  return {
    warrantyRepository,
    findWarrantyById,
    save,
    productRepository,
    findProductById,
    reminderRepository,
    findByWarrantyId,
    today,
    clock,
  };
}

/** Entrada estándar: identificador de la garantía existente y cambios. */
function input(
  changes: Omit<WarrantyChanges, 'updatedAt'>,
): UpdateWarrantyInput {
  return { id: WARRANTY_ID, changes };
}

describe('UpdateWarrantyUseCase', () => {
  test('actualiza los campos, conserva id/productId/createdAt, fija updatedAt con Clock, valida el producto, guarda y devuelve', async () => {
    const {
      warrantyRepository,
      findWarrantyById,
      save,
      productRepository,
      findProductById,
      reminderRepository,
      findByWarrantyId,
      today,
      clock,
    } = createDoubles();
    findWarrantyById.mockResolvedValue(existingWarranty());
    findProductById.mockResolvedValue(existingProduct());
    const useCase = new UpdateWarrantyUseCase({
      warrantyRepository,
      productRepository,
      reminderRepository,
      clock,
    });

    const updated = await useCase.execute(
      input({ provider: 'Bosch México', coverage: 'Cobertura ampliada' }),
    );

    expect(findWarrantyById).toHaveBeenCalledWith(WARRANTY_ID);
    expect(findProductById).toHaveBeenCalledWith('product-taladro');
    expect(today).toHaveBeenCalledTimes(1);

    const expected = updateWarranty(
      existingWarranty(),
      {
        provider: 'Bosch México',
        coverage: 'Cobertura ampliada',
        updatedAt: TODAY,
      },
      existingProduct().purchaseDate,
    );
    expect(updated).toEqual(expected);
    expect(updated.id).toBe(WARRANTY_ID);
    expect(updated.productId).toBe('product-taladro');
    expect(updated.createdAt).toBe('2026-11-01');
    expect(updated.updatedAt).toBe(TODAY);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(expected);
    // El cambio no afecta a la planificación: no consulta recordatorios.
    expect(findByWarrantyId).not.toHaveBeenCalled();
  });

  test('lanza NotFoundError y no consulta el producto ni guarda cuando la garantía no existe', async () => {
    const {
      warrantyRepository,
      findWarrantyById,
      save,
      productRepository,
      findProductById,
      reminderRepository,
      clock,
    } = createDoubles();
    findWarrantyById.mockResolvedValue(null);
    const useCase = new UpdateWarrantyUseCase({
      warrantyRepository,
      productRepository,
      reminderRepository,
      clock,
    });

    let thrown: unknown;
    try {
      await useCase.execute(input({ provider: 'Bosch México' }));
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(NotFoundError);
    expect((thrown as NotFoundError).entity).toBe('Warranty');
    expect((thrown as NotFoundError).id).toBe(WARRANTY_ID);
    expect(findProductById).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  test('lanza NotFoundError y no consulta recordatorios ni guarda cuando el producto no existe', async () => {
    const {
      warrantyRepository,
      findWarrantyById,
      save,
      productRepository,
      findProductById,
      reminderRepository,
      findByWarrantyId,
      clock,
    } = createDoubles();
    findWarrantyById.mockResolvedValue(existingWarranty());
    findProductById.mockResolvedValue(null);
    const useCase = new UpdateWarrantyUseCase({
      warrantyRepository,
      productRepository,
      reminderRepository,
      clock,
    });

    let thrown: unknown;
    try {
      await useCase.execute(input({ provider: 'Bosch México' }));
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(NotFoundError);
    expect((thrown as NotFoundError).entity).toBe('Product');
    expect((thrown as NotFoundError).id).toBe('product-taladro');
    expect(findByWarrantyId).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  test('lanza ConflictError y no guarda al cambiar startDate con recordatorios existentes (cualquier estado)', async () => {
    const {
      warrantyRepository,
      findWarrantyById,
      save,
      productRepository,
      findProductById,
      reminderRepository,
      findByWarrantyId,
      clock,
    } = createDoubles();
    findWarrantyById.mockResolvedValue(existingWarranty());
    findProductById.mockResolvedValue(existingProduct());
    findByWarrantyId.mockResolvedValue([
      reminderWithStatus('sent'),
      reminderWithStatus('cancelled'),
    ]);
    const useCase = new UpdateWarrantyUseCase({
      warrantyRepository,
      productRepository,
      reminderRepository,
      clock,
    });

    let thrown: unknown;
    try {
      await useCase.execute(input({ startDate: '2026-11-25' }));
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(ConflictError);
    expect((thrown as ConflictError).message).toContain(WARRANTY_ID);
    expect(findByWarrantyId).toHaveBeenCalledTimes(1);
    expect(findByWarrantyId).toHaveBeenCalledWith(WARRANTY_ID);
    expect(save).not.toHaveBeenCalled();
  });

  test('lanza ConflictError y no guarda al cambiar durationMonths con recordatorios existentes', async () => {
    const {
      warrantyRepository,
      findWarrantyById,
      save,
      productRepository,
      findProductById,
      reminderRepository,
      findByWarrantyId,
      clock,
    } = createDoubles();
    findWarrantyById.mockResolvedValue(existingWarranty());
    findProductById.mockResolvedValue(existingProduct());
    findByWarrantyId.mockResolvedValue([reminderWithStatus('scheduled')]);
    const useCase = new UpdateWarrantyUseCase({
      warrantyRepository,
      productRepository,
      reminderRepository,
      clock,
    });

    let thrown: unknown;
    try {
      await useCase.execute(input({ durationMonths: 24 }));
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(ConflictError);
    expect(findByWarrantyId).toHaveBeenCalledWith(WARRANTY_ID);
    expect(save).not.toHaveBeenCalled();
  });

  test('permite el cambio real de startDate cuando la garantía no tiene recordatorios', async () => {
    const {
      warrantyRepository,
      findWarrantyById,
      save,
      productRepository,
      findProductById,
      reminderRepository,
      findByWarrantyId,
      clock,
    } = createDoubles();
    findWarrantyById.mockResolvedValue(existingWarranty());
    findProductById.mockResolvedValue(existingProduct());
    findByWarrantyId.mockResolvedValue([]);
    const useCase = new UpdateWarrantyUseCase({
      warrantyRepository,
      productRepository,
      reminderRepository,
      clock,
    });

    const updated = await useCase.execute(input({ startDate: '2026-11-25' }));

    expect(findByWarrantyId).toHaveBeenCalledTimes(1);
    const expected = updateWarranty(
      existingWarranty(),
      { startDate: '2026-11-25', updatedAt: TODAY },
      existingProduct().purchaseDate,
    );
    // La duración se conserva y endDate se recalcula desde el nuevo inicio.
    expect(updated).toEqual(expected);
    expect(updated.endDate).toBe('2027-11-25');
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(expected);
  });

  test('un cambio de solo isArchived no consulta recordatorios aunque existan', async () => {
    const {
      warrantyRepository,
      findWarrantyById,
      save,
      productRepository,
      findProductById,
      reminderRepository,
      findByWarrantyId,
      clock,
    } = createDoubles();
    findWarrantyById.mockResolvedValue(existingWarranty());
    findProductById.mockResolvedValue(existingProduct());
    findByWarrantyId.mockResolvedValue([reminderWithStatus('scheduled')]);
    const useCase = new UpdateWarrantyUseCase({
      warrantyRepository,
      productRepository,
      reminderRepository,
      clock,
    });

    const updated = await useCase.execute(input({ isArchived: true }));

    expect(findByWarrantyId).not.toHaveBeenCalled();
    expect(updated.isArchived).toBe(true);
    // El resto de la garantía queda intacto, incluida su planificación.
    expect(updated.startDate).toBe('2026-11-20');
    expect(updated.endDate).toBe('2027-11-20');
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(updated);
  });

  test('un startDate con el mismo valor no es un cambio real y no consulta recordatorios', async () => {
    const {
      warrantyRepository,
      findWarrantyById,
      save,
      productRepository,
      findProductById,
      reminderRepository,
      findByWarrantyId,
      clock,
    } = createDoubles();
    findWarrantyById.mockResolvedValue(existingWarranty());
    findProductById.mockResolvedValue(existingProduct());
    findByWarrantyId.mockResolvedValue([reminderWithStatus('scheduled')]);
    const useCase = new UpdateWarrantyUseCase({
      warrantyRepository,
      productRepository,
      reminderRepository,
      clock,
    });

    const updated = await useCase.execute(input({ startDate: '2026-11-20' }));

    expect(findByWarrantyId).not.toHaveBeenCalled();
    expect(updated.startDate).toBe('2026-11-20');
    expect(updated.updatedAt).toBe(TODAY);
    expect(save).toHaveBeenCalledTimes(1);
  });

  test('propaga el DomainValidationError de la factoría sin consultar recordatorios ni guardar', async () => {
    const {
      warrantyRepository,
      findWarrantyById,
      save,
      productRepository,
      findProductById,
      reminderRepository,
      findByWarrantyId,
      clock,
    } = createDoubles();
    findWarrantyById.mockResolvedValue(existingWarranty());
    findProductById.mockResolvedValue(existingProduct());
    const useCase = new UpdateWarrantyUseCase({
      warrantyRepository,
      productRepository,
      reminderRepository,
      clock,
    });

    let thrown: unknown;
    try {
      // Anterior a la fecha de compra del producto (2026-11-15).
      await useCase.execute(input({ startDate: '2026-11-10' }));
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(DomainValidationError);
    expect((thrown as DomainValidationError).field).toBe('startDate');
    expect(findByWarrantyId).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  test('propaga sin envolver el error del repositorio al guardar', async () => {
    const {
      warrantyRepository,
      findWarrantyById,
      save,
      productRepository,
      findProductById,
      reminderRepository,
      clock,
    } = createDoubles();
    findWarrantyById.mockResolvedValue(existingWarranty());
    findProductById.mockResolvedValue(existingProduct());
    const failure = new Error('fallo de escritura del almacenamiento');
    save.mockRejectedValue(failure);
    const useCase = new UpdateWarrantyUseCase({
      warrantyRepository,
      productRepository,
      reminderRepository,
      clock,
    });

    await expect(
      useCase.execute(input({ provider: 'Bosch México' })),
    ).rejects.toBe(failure);
    expect(save).toHaveBeenCalledTimes(1);
  });
});
