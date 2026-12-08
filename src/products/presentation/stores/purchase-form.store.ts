import { create } from 'zustand';

import type { StoredFile } from '@/attachments/domain/services/file-storage';

/** Pasos del flujo de nueva compra (SPEC 11): a lo sumo uno activo. */
export type PurchaseFormStepName = 'source' | 'camera' | 'gallery' | 'reading' | 'form';

/** Paso activo del flujo, con la forma de la spec (flags booleanos). */
export interface PurchaseFormStep {
  readonly source: boolean;
  readonly camera: boolean;
  readonly gallery: boolean;
  readonly reading: boolean;
  readonly form: boolean;
}

/** Valores por defecto para la entrada manual (fecha hoy + preferencia). */
export interface ManualFormDefaults {
  readonly today: string;
  readonly defaultMonths: number;
}

/** Valores detectados por el OCR simulado que rellenan el formulario. */
export interface DetectedReceiptFields {
  readonly storeName: string;
  readonly purchaseDate: string;
  readonly price: string;
  readonly defaultMonths: number;
}

/** Errores de validación del formulario de alta. */
export interface PurchaseFormFieldErrors {
  readonly product?: string;
  readonly store?: string;
  readonly date?: string;
  readonly price?: string;
  readonly category?: string;
  readonly months?: string;
}

/** Campos del formulario de alta: estado efímero de UI, no entidades. */
export interface PurchaseFormFields {
  readonly productName: string;
  readonly storeName: string;
  readonly purchaseDate: string;
  readonly price: string;
  readonly categoryId: string | null;
  readonly months: number;
  readonly hasReceipt: boolean;
  /** Campos rellenados por la lectura del recibo → etiqueta DETECTADO. */
  readonly detected: { readonly store: boolean; readonly date: boolean; readonly price: boolean };
  readonly errors: PurchaseFormFieldErrors;
}

/**
 * Estado efímero del flujo de nueva compra (SPEC 11): paso actual y
 * formulario de alta. El guardado real lo hace `RegisterPurchaseUseCase`
 * mediante React Query; aquí solo vive lo que la UI está mostrando.
 */
export interface PurchaseFormState extends PurchaseFormStep {
  readonly fields: PurchaseFormFields;
  /**
   * Recibo guardado con `FileStorage` (SPEC 13): metadatos reales de la
   * imagen capturada o elegida. `null` mientras no haya captura (o si
   * el guardado falló: el alta continúa sin recibo, nunca se bloquea).
   * No es un campo del formulario: acompaña al paso, no al usuario.
   */
  readonly receiptFile: StoredFile | null;
  openFlow: () => void;
  closeFlow: () => void;
  goToSource: () => void;
  goToCamera: () => void;
  goToGallery: () => void;
  startReading: () => void;
  /** Fija el recibo guardado que acompañará al alta (SPEC 13). */
  setReceiptFile: (file: StoredFile) => void;
  openManualForm: (defaults: ManualFormDefaults) => void;
  applyDetectedReceipt: (detected: DetectedReceiptFields) => void;
  setProductName: (value: string) => void;
  setStoreName: (value: string) => void;
  setPurchaseDate: (value: string) => void;
  setPrice: (value: string) => void;
  setCategory: (categoryId: string | null) => void;
  /** Botones −/+: el formulario admite entre 1 y 120 meses (SPEC 11). */
  decrementMonths: () => void;
  incrementMonths: () => void;
  setMonths: (months: number) => void;
  setErrors: (errors: PurchaseFormFieldErrors) => void;
}

/** Límite de meses del formulario: subconjunto válido de la regla 1–240. */
const MIN_FORM_MONTHS = 1;
const MAX_FORM_MONTHS = 120;

const NO_STEP: PurchaseFormStep = {
  source: false,
  camera: false,
  gallery: false,
  reading: false,
  form: false,
};

const step = (name: PurchaseFormStepName): PurchaseFormStep => ({
  ...NO_STEP,
  [name]: true,
});

function emptyFields(): PurchaseFormFields {
  return {
    productName: '',
    storeName: '',
    purchaseDate: '',
    price: '',
    categoryId: null,
    months: 12,
    hasReceipt: false,
    detected: { store: false, date: false, price: false },
    errors: {},
  };
}

function clampMonths(months: number): number {
  return Math.min(MAX_FORM_MONTHS, Math.max(MIN_FORM_MONTHS, months));
}

export const usePurchaseFormStore = create<PurchaseFormState>()((set) => ({
  ...NO_STEP,
  fields: emptyFields(),
  receiptFile: null,
  openFlow: () => set({ ...step('source'), fields: emptyFields(), receiptFile: null }),
  closeFlow: () => set({ ...NO_STEP, fields: emptyFields(), receiptFile: null }),
  goToSource: () => set(step('source')),
  goToCamera: () => set(step('camera')),
  goToGallery: () => set(step('gallery')),
  startReading: () => set(step('reading')),
  setReceiptFile: (file) => set({ receiptFile: file }),
  openManualForm: ({ today, defaultMonths }) =>
    set({
      ...step('form'),
      fields: { ...emptyFields(), purchaseDate: today, months: clampMonths(defaultMonths) },
    }),
  applyDetectedReceipt: ({ storeName, purchaseDate, price, defaultMonths }) =>
    set({
      ...step('form'),
      fields: {
        ...emptyFields(),
        storeName,
        purchaseDate,
        price,
        months: clampMonths(defaultMonths),
        hasReceipt: true,
        detected: { store: true, date: true, price: true },
      },
    }),
  setProductName: (value) =>
    set((state) => ({ fields: { ...state.fields, productName: value, errors: { ...state.fields.errors, product: undefined } } })),
  setStoreName: (value) =>
    set((state) => ({
      fields: {
        ...state.fields,
        storeName: value,
        detected: { ...state.fields.detected, store: false },
        errors: { ...state.fields.errors, store: undefined },
      },
    })),
  setPurchaseDate: (value) =>
    set((state) => ({
      fields: {
        ...state.fields,
        purchaseDate: value,
        detected: { ...state.fields.detected, date: false },
        errors: { ...state.fields.errors, date: undefined },
      },
    })),
  setPrice: (value) =>
    set((state) => ({
      fields: {
        ...state.fields,
        price: value,
        detected: { ...state.fields.detected, price: false },
        errors: { ...state.fields.errors, price: undefined },
      },
    })),
  setCategory: (categoryId) =>
    set((state) => ({
      fields: { ...state.fields, categoryId, errors: { ...state.fields.errors, category: undefined } },
    })),
  decrementMonths: () =>
    set((state) => ({
      fields: { ...state.fields, months: clampMonths(state.fields.months - 1), errors: { ...state.fields.errors, months: undefined } },
    })),
  incrementMonths: () =>
    set((state) => ({
      fields: { ...state.fields, months: clampMonths(state.fields.months + 1), errors: { ...state.fields.errors, months: undefined } },
    })),
  setMonths: (months) =>
    set((state) => ({
      fields: { ...state.fields, months: clampMonths(months), errors: { ...state.fields.errors, months: undefined } },
    })),
  setErrors: (errors) => set((state) => ({ fields: { ...state.fields, errors } })),
}));
