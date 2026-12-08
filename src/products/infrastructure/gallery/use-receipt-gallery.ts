import {
  launchImageLibraryAsync,
  useMediaLibraryPermissions,
} from 'expo-image-picker';

/**
 * Imagen elegida de la galería, en la forma que consume la presentación
 * (SPEC 13): los tipos de `expo-image-picker` no salen de este módulo y
 * ningún componente importa la librería.
 */
export interface PickedReceiptImage {
  /** URI de origen: `file://`/`content://` en nativo, blob URL en web. */
  readonly sourceUri: string;
  /** Nombre original del archivo; `null` cuando el selector no lo entrega. */
  readonly fileName: string | null;
  readonly mimeType: string;
  readonly width: number;
  readonly height: number;
}

/**
 * Hook adaptador de la galería (SPEC 13): el ÚNICO módulo de `src/` que
 * importa `expo-image-picker`.
 *
 * A diferencia de la cámara, el selector es una UI del sistema que se
 * abre desde la acción del usuario — no hay pantalla propia que
 * conservar. La mecánica queda aquí:
 *
 * - `ensurePermission` consulta y, si hace falta, pide el permiso de
 *   fotos antes de abrir el selector. En Android moderno e iOS el
 *   photo picker del sistema no lo exige, y en web siempre está
 *   concedido: pedirlo es inofensivo y cubre los dispositivos legacy.
 * - `pickReceiptImage` abre la galería y devuelve la imagen elegida o
 *   `null` si el usuario canceló; nunca inventa un resultado.
 */
export function useReceiptGallery() {
  const [permission, requestPermission, getPermission] =
    useMediaLibraryPermissions();

  /** Garantiza el permiso de fotos; `false` cuando está denegado. */
  async function ensurePermission(): Promise<boolean> {
    let current = permission;
    if (current === null) {
      current = await getPermission();
    }
    if (current.granted) {
      return true;
    }
    if (current.canAskAgain) {
      const requested = await requestPermission();
      return requested.granted;
    }
    return false;
  }

  /** Abre la galería; `null` si el usuario canceló la selección. */
  async function pickReceiptImage(): Promise<PickedReceiptImage | null> {
    const result = await launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: false,
    });
    if (result.canceled || result.assets.length === 0) {
      return null;
    }
    const asset = result.assets[0]!;
    return {
      sourceUri: asset.uri,
      fileName: asset.fileName ?? null,
      mimeType: asset.mimeType ?? 'image/jpeg',
      width: asset.width,
      height: asset.height,
    };
  }

  return { ensurePermission, pickReceiptImage };
}
