import type { Warranty } from '../../../../src/warranties/domain/entities/warranty.entity';
import type { WarrantyRepository } from '../../../../src/warranties/domain/repositories/warranty.repository';
import type { Reminder } from '../../../../src/reminders/domain/entities/reminder.entity';
import type { ReminderRepository } from '../../../../src/reminders/domain/repositories/reminder.repository';
import type { Claim } from '../../../../src/claims/domain/entities/claim.entity';
import type { ClaimRepository } from '../../../../src/claims/domain/repositories/claim.repository';
import type {
  Attachment,
  AttachmentOwner,
} from '../../../../src/attachments/domain/entities/attachment.entity';
import type { AttachmentRepository } from '../../../../src/attachments/domain/repositories/attachment.repository';
import type { TransactionManager } from '../../../../src/shared/application/ports/transaction-manager';
import { DeleteWarrantyUseCase } from '../../../../src/warranties/application/use-cases/delete-warranty.use-case';

const WARRANTY_ID = 'warranty-fabricante-taladro';

/** Garantía raíz del agregado. */
function aggregateWarranty(): Warranty {
  return {
    id: WARRANTY_ID,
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

/** Adjunto de la garantía. */
function warrantyCardAttachment(suffix: string): Attachment {
  return {
    id: `attachment-warranty-card-${suffix}`,
    ownerType: 'warranty',
    ownerId: WARRANTY_ID,
    kind: 'warranty_card',
    fileUri: `file://docs/warranty-card-${suffix}.pdf`,
    fileName: `warranty-card-${suffix}.pdf`,
    mimeType: 'application/pdf',
    sizeBytes: 90_000,
    createdAt: '2026-11-20',
  };
}

/** Recordatorio de la garantía. */
function reminderWithOffset(offsetDays: number): Reminder {
  return {
    id: `reminder-offset-${offsetDays}`,
    warrantyId: WARRANTY_ID,
    offsetDays,
    fireAt: '2027-10-21',
    status: 'scheduled',
    createdAt: '2026-11-20',
  };
}

/** Reclamación de la garantía. */
function brokenClaim(): Claim {
  return {
    id: 'claim-broken-chuck',
    warrantyId: WARRANTY_ID,
    issue: 'Mandril flojo',
    status: 'open',
    openedAt: '2026-11-25',
    updatedAt: '2026-11-25',
  };
}

/** Segunda reclamación, sin adjuntos. */
function ticketClaim(): Claim {
  return {
    id: 'claim-ticket-loose',
    warrantyId: WARRANTY_ID,
    issue: 'Cable suelto',
    status: 'in_progress',
    ticketNumber: 'BOS-114529',
    openedAt: '2026-11-28',
    updatedAt: '2026-12-01',
  };
}

/** Adjunto de la primera reclamación. */
function claimPhotoAttachment(): Attachment {
  return {
    id: 'attachment-claim-photo',
    ownerType: 'claim',
    ownerId: 'claim-broken-chuck',
    kind: 'photo',
    fileUri: 'file://photos/chuck.jpg',
    fileName: 'chuck.jpg',
    mimeType: 'image/jpeg',
    sizeBytes: 480_000,
    createdAt: '2026-11-25',
  };
}

/** Datos que sirven los dobles de los puertos. */
interface ScenarioData {
  readonly warranty: Warranty | null;
  readonly warrantyAttachments: readonly Attachment[];
  readonly reminders: readonly Reminder[];
  readonly claims: readonly Claim[];
  readonly attachmentsByClaim: Readonly<
    Record<string, readonly Attachment[]>
  >;
  /** Etiqueta de la operación que debe fallar (propaga el error). */
  readonly failAt?: string;
  /** `false`: el doble de `TransactionManager` no ejecuta el callback. */
  readonly invokeOperation?: boolean;
}

/** Agregado completo: garantía con adjuntos, recordatorios y dos reclamaciones. */
function fullCascadeData(): ScenarioData {
  return {
    warranty: aggregateWarranty(),
    warrantyAttachments: [warrantyCardAttachment('1'), warrantyCardAttachment('2')],
    reminders: [reminderWithOffset(30), reminderWithOffset(7)],
    claims: [brokenClaim(), ticketClaim()],
    attachmentsByClaim: {
      'claim-broken-chuck': [claimPhotoAttachment()],
      'claim-ticket-loose': [],
    },
  };
}

/** Garantía sin ninguna dependencia. */
function noDependenciesData(): ScenarioData {
  return {
    warranty: aggregateWarranty(),
    warrantyAttachments: [],
    reminders: [],
    claims: [],
    attachmentsByClaim: {},
  };
}

/** Garantía ausente. */
function absentWarrantyData(): ScenarioData {
  return {
    warranty: null,
    warrantyAttachments: [],
    reminders: [],
    claims: [],
    attachmentsByClaim: {},
  };
}

/**
 * Dobles de los cinco puertos del caso de uso. Cada operación registra su
 * etiqueta en `order` cuando se ejecuta, lo que permite verificar la
 * secuencia exacta de la cascada; `failAt` hace fallar una operación
 * concreta para probar la propagación.
 */
function createScenario(data: ScenarioData): {
  order: string[];
  runInTransaction: jest.Mock;
  useCase: DeleteWarrantyUseCase;
} {
  const order: string[] = [];

  const maybeFail = (entry: string): void => {
    if (data.failAt !== undefined && data.failAt === entry) {
      throw new Error(`fallo simulado en ${entry}`);
    }
  };

  const runInTransaction = jest.fn(
    async (operation: () => Promise<void>): Promise<void> => {
      order.push('transaction.runInTransaction');
      if (data.invokeOperation === false) {
        return;
      }
      await operation();
    },
  );
  // `jest.fn` infiere una firma concreta (no genérica); el puerto exige
  // la firma genérica `runInTransaction<T>`, de ahí la conversión de doble.
  const transactionManager: TransactionManager = {
    runInTransaction:
      runInTransaction as unknown as TransactionManager['runInTransaction'],
  };

  const warrantyRepository: WarrantyRepository = {
    findById: jest.fn(async (id: string): Promise<Warranty | null> => {
      const entry = `warranty.findById:${id}`;
      order.push(entry);
      maybeFail(entry);
      return data.warranty;
    }),
    findAll: jest.fn(),
    findByProductId: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(async (id: string): Promise<void> => {
      const entry = `warranty.delete:${id}`;
      order.push(entry);
      maybeFail(entry);
    }),
  };

  const reminderRepository: ReminderRepository = {
    findById: jest.fn(),
    findAll: jest.fn(),
    findByWarrantyId: jest.fn(
      async (warrantyId: string): Promise<readonly Reminder[]> => {
        const entry = `reminder.findByWarrantyId:${warrantyId}`;
        order.push(entry);
        maybeFail(entry);
        return data.reminders;
      },
    ),
    save: jest.fn(),
    delete: jest.fn(async (id: string): Promise<void> => {
      const entry = `reminder.delete:${id}`;
      order.push(entry);
      maybeFail(entry);
    }),
  };

  const claimRepository: ClaimRepository = {
    findById: jest.fn(),
    findAll: jest.fn(),
    findByWarrantyId: jest.fn(
      async (warrantyId: string): Promise<readonly Claim[]> => {
        const entry = `claim.findByWarrantyId:${warrantyId}`;
        order.push(entry);
        maybeFail(entry);
        return data.claims;
      },
    ),
    save: jest.fn(),
    delete: jest.fn(async (id: string): Promise<void> => {
      const entry = `claim.delete:${id}`;
      order.push(entry);
      maybeFail(entry);
    }),
  };

  const attachmentRepository: AttachmentRepository = {
    findById: jest.fn(),
    findAll: jest.fn(),
    findByOwner: jest.fn(
      async (
        ownerType: AttachmentOwner,
        ownerId: string,
      ): Promise<readonly Attachment[]> => {
        const entry = `attachment.findByOwner:${ownerType}:${ownerId}`;
        order.push(entry);
        maybeFail(entry);
        if (ownerType === 'warranty') {
          return data.warrantyAttachments;
        }
        return data.attachmentsByClaim[ownerId] ?? [];
      },
    ),
    save: jest.fn(),
    delete: jest.fn(async (id: string): Promise<void> => {
      const entry = `attachment.delete:${id}`;
      order.push(entry);
      maybeFail(entry);
    }),
  };

  const useCase = new DeleteWarrantyUseCase({
    warrantyRepository,
    reminderRepository,
    claimRepository,
    attachmentRepository,
    transactionManager,
  });

  return { order, runInTransaction, useCase };
}

/** Orden esperado de la cascada completa del agregado de `fullCascadeData`. */
function expectedCascadeOrder(): string[] {
  return [
    'transaction.runInTransaction',
    `warranty.findById:${WARRANTY_ID}`,
    `attachment.findByOwner:warranty:${WARRANTY_ID}`,
    'attachment.delete:attachment-warranty-card-1',
    'attachment.delete:attachment-warranty-card-2',
    `reminder.findByWarrantyId:${WARRANTY_ID}`,
    'reminder.delete:reminder-offset-30',
    'reminder.delete:reminder-offset-7',
    `claim.findByWarrantyId:${WARRANTY_ID}`,
    // Primera reclamación: su adjunto antes que la reclamación.
    'attachment.findByOwner:claim:claim-broken-chuck',
    'attachment.delete:attachment-claim-photo',
    'claim.delete:claim-broken-chuck',
    // Segunda reclamación: sin adjuntos, pero con su consulta.
    'attachment.findByOwner:claim:claim-ticket-loose',
    'claim.delete:claim-ticket-loose',
    // La garantía se elimina al final.
    `warranty.delete:${WARRANTY_ID}`,
  ];
}

describe('DeleteWarrantyUseCase', () => {
  test('ejecuta la cascada completa en una única transacción y en el orden correcto', async () => {
    const scenario = createScenario(fullCascadeData());

    await expect(scenario.useCase.execute(WARRANTY_ID)).resolves.toBeUndefined();

    expect(scenario.runInTransaction).toHaveBeenCalledTimes(1);
    expect(scenario.order).toEqual(expectedCascadeOrder());
  });

  test('no ejecuta ninguna lectura ni escritura fuera del callback transaccional', async () => {
    const scenario = createScenario({
      ...fullCascadeData(),
      invokeOperation: false,
    });

    await expect(scenario.useCase.execute(WARRANTY_ID)).resolves.toBeUndefined();

    // El único registro es el intento de transacción: el resto del trabajo
    // vive dentro del callback que el doble nunca ejecutó.
    expect(scenario.runInTransaction).toHaveBeenCalledTimes(1);
    expect(scenario.order).toEqual(['transaction.runInTransaction']);
  });

  test('elimina la garantía sin dependencias tras consultar sus relaciones vacías', async () => {
    const scenario = createScenario(noDependenciesData());

    await expect(scenario.useCase.execute(WARRANTY_ID)).resolves.toBeUndefined();

    expect(scenario.order).toEqual([
      'transaction.runInTransaction',
      `warranty.findById:${WARRANTY_ID}`,
      `attachment.findByOwner:warranty:${WARRANTY_ID}`,
      `reminder.findByWarrantyId:${WARRANTY_ID}`,
      `claim.findByWarrantyId:${WARRANTY_ID}`,
      `warranty.delete:${WARRANTY_ID}`,
    ]);
  });

  test('termina sin más consultas ni borrados cuando la garantía no existe', async () => {
    const scenario = createScenario(absentWarrantyData());

    await expect(
      scenario.useCase.execute('warranty-inexistente'),
    ).resolves.toBeUndefined();

    expect(scenario.runInTransaction).toHaveBeenCalledTimes(1);
    expect(scenario.order).toEqual([
      'transaction.runInTransaction',
      'warranty.findById:warranty-inexistente',
    ]);
  });

  test('propaga el error de mitad de cascada sin borrados posteriores al punto de fallo', async () => {
    const failEntry = 'claim.delete:claim-broken-chuck';
    const scenario = createScenario({
      ...fullCascadeData(),
      failAt: failEntry,
    });

    await expect(scenario.useCase.execute(WARRANTY_ID)).rejects.toThrow(
      `fallo simulado en ${failEntry}`,
    );

    // Ni la segunda reclamación ni la garantía se procesan tras el fallo.
    const expected = expectedCascadeOrder();
    expect(scenario.order).toEqual(
      expected.slice(0, expected.indexOf(failEntry) + 1),
    );
  });

  test('propaga sin envolver el error del TransactionManager sin ejecutar la cascada', async () => {
    const scenario = createScenario(fullCascadeData());
    const failure = new Error('fallo al abrir la transacción');
    scenario.runInTransaction.mockRejectedValueOnce(failure);

    await expect(scenario.useCase.execute(WARRANTY_ID)).rejects.toBe(failure);
    expect(scenario.order).toEqual([]);
  });
});
