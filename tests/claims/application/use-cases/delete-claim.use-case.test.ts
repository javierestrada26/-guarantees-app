import type { Claim } from '../../../../src/claims/domain/entities/claim.entity';
import type { ClaimRepository } from '../../../../src/claims/domain/repositories/claim.repository';
import type {
  Attachment,
  AttachmentOwner,
} from '../../../../src/attachments/domain/entities/attachment.entity';
import type { AttachmentRepository } from '../../../../src/attachments/domain/repositories/attachment.repository';
import type { TransactionManager } from '../../../../src/shared/application/ports/transaction-manager';
import { DeleteClaimUseCase } from '../../../../src/claims/application/use-cases/delete-claim.use-case';

const CLAIM_ID = 'claim-broken-chuck';

/** Reclamación raíz del agregado. */
function aggregateClaim(): Claim {
  return {
    id: CLAIM_ID,
    warrantyId: 'warranty-fabricante-taladro',
    issue: 'Mandril flojo',
    status: 'open',
    openedAt: '2026-11-25',
    updatedAt: '2026-11-25',
  };
}

/** Adjunto de la reclamación. */
function claimAttachment(
  suffix: string,
  kind: Attachment['kind'],
): Attachment {
  return {
    id: `attachment-claim-${suffix}`,
    ownerType: 'claim',
    ownerId: CLAIM_ID,
    kind,
    fileUri: `file://docs/claim-${suffix}`,
    fileName: `claim-${suffix}`,
    mimeType: 'image/jpeg',
    sizeBytes: 480_000,
    createdAt: '2026-11-25',
  };
}

/** Datos que sirven los dobles de los puertos. */
interface ScenarioData {
  readonly claim: Claim | null;
  readonly claimAttachments: readonly Attachment[];
  /** Etiqueta de la operación que debe fallar (propaga el error). */
  readonly failAt?: string;
  /** `false`: el doble de `TransactionManager` no ejecuta el callback. */
  readonly invokeOperation?: boolean;
}

/** Agregado completo: reclamación con dos adjuntos. */
function fullCascadeData(): ScenarioData {
  return {
    claim: aggregateClaim(),
    claimAttachments: [
      claimAttachment('photo', 'photo'),
      claimAttachment('invoice', 'invoice'),
    ],
  };
}

/** Reclamación sin adjuntos. */
function noAttachmentsData(): ScenarioData {
  return {
    claim: aggregateClaim(),
    claimAttachments: [],
  };
}

/** Reclamación ausente. */
function absentClaimData(): ScenarioData {
  return {
    claim: null,
    claimAttachments: [],
  };
}

/**
 * Dobles de los tres puertos del caso de uso. Cada operación registra su
 * etiqueta en `order` cuando se ejecuta, lo que permite verificar la
 * secuencia exacta de la cascada; `failAt` hace fallar una operación
 * concreta para probar la propagación.
 */
function createScenario(data: ScenarioData): {
  order: string[];
  runInTransaction: jest.Mock;
  useCase: DeleteClaimUseCase;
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

  const claimRepository: ClaimRepository = {
    findById: jest.fn(async (id: string): Promise<Claim | null> => {
      const entry = `claim.findById:${id}`;
      order.push(entry);
      maybeFail(entry);
      return data.claim;
    }),
    findAll: jest.fn(),
    findByWarrantyId: jest.fn(),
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
        return data.claimAttachments;
      },
    ),
    save: jest.fn(),
    delete: jest.fn(async (id: string): Promise<void> => {
      const entry = `attachment.delete:${id}`;
      order.push(entry);
      maybeFail(entry);
    }),
  };

  const useCase = new DeleteClaimUseCase({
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
    `claim.findById:${CLAIM_ID}`,
    `attachment.findByOwner:claim:${CLAIM_ID}`,
    'attachment.delete:attachment-claim-photo',
    'attachment.delete:attachment-claim-invoice',
    // La reclamación se elimina al final.
    `claim.delete:${CLAIM_ID}`,
  ];
}

describe('DeleteClaimUseCase', () => {
  test('ejecuta la cascada de adjuntos y reclamación en una única transacción y en el orden correcto', async () => {
    const scenario = createScenario(fullCascadeData());

    await expect(scenario.useCase.execute(CLAIM_ID)).resolves.toBeUndefined();

    expect(scenario.runInTransaction).toHaveBeenCalledTimes(1);
    expect(scenario.order).toEqual(expectedCascadeOrder());
  });

  test('no ejecuta ninguna lectura ni escritura fuera del callback transaccional', async () => {
    const scenario = createScenario({
      ...fullCascadeData(),
      invokeOperation: false,
    });

    await expect(scenario.useCase.execute(CLAIM_ID)).resolves.toBeUndefined();

    // El único registro es el intento de transacción: el resto del trabajo
    // vive dentro del callback que el doble nunca ejecutó.
    expect(scenario.runInTransaction).toHaveBeenCalledTimes(1);
    expect(scenario.order).toEqual(['transaction.runInTransaction']);
  });

  test('elimina la reclamación sin adjuntos tras consultar su relación vacía', async () => {
    const scenario = createScenario(noAttachmentsData());

    await expect(scenario.useCase.execute(CLAIM_ID)).resolves.toBeUndefined();

    expect(scenario.order).toEqual([
      'transaction.runInTransaction',
      `claim.findById:${CLAIM_ID}`,
      `attachment.findByOwner:claim:${CLAIM_ID}`,
      `claim.delete:${CLAIM_ID}`,
    ]);
  });

  test('termina sin más consultas ni borrados cuando la reclamación no existe', async () => {
    const scenario = createScenario(absentClaimData());

    await expect(
      scenario.useCase.execute('claim-inexistente'),
    ).resolves.toBeUndefined();

    expect(scenario.runInTransaction).toHaveBeenCalledTimes(1);
    expect(scenario.order).toEqual([
      'transaction.runInTransaction',
      'claim.findById:claim-inexistente',
    ]);
  });

  test('propaga el error de mitad de cascada sin borrados posteriores al punto de fallo', async () => {
    const failEntry = 'attachment.delete:attachment-claim-invoice';
    const scenario = createScenario({
      ...fullCascadeData(),
      failAt: failEntry,
    });

    await expect(scenario.useCase.execute(CLAIM_ID)).rejects.toThrow(
      `fallo simulado en ${failEntry}`,
    );

    // La reclamación no se elimina tras el fallo intermedio.
    const expected = expectedCascadeOrder();
    expect(scenario.order).toEqual(
      expected.slice(0, expected.indexOf(failEntry) + 1),
    );
  });

  test('propaga sin envolver el error del TransactionManager sin ejecutar la cascada', async () => {
    const scenario = createScenario(fullCascadeData());
    const failure = new Error('fallo al abrir la transacción');
    scenario.runInTransaction.mockRejectedValueOnce(failure);

    await expect(scenario.useCase.execute(CLAIM_ID)).rejects.toBe(failure);
    expect(scenario.order).toEqual([]);
  });
});
