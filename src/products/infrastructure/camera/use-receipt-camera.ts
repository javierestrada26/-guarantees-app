import { useEffect, useRef, useState } from 'react';
import {
  CameraView,
  useCameraPermissions,
  type CameraCapturedPicture,
  type CameraMountError,
} from 'expo-camera';
import type { PermissionResponse } from 'expo';

/**
 * Imagen capturada por la cámara, en la forma que consume la
 * presentación (SPEC 13): los tipos de `expo-camera` no salen de este
 * módulo y ningún componente importa la librería.
 */
export interface CapturedReceiptImage {
  /** URI de origen: `file://` temporal en nativo, data URL en web. */
  readonly sourceUri: string;
  readonly width: number;
  readonly height: number;
  readonly mimeType: string;
}

/** Mapa el formato crudo de `expo-camera` al mime type del archivo. */
function mimeTypeOfPicture(picture: CameraCapturedPicture): string {
  return picture.format === 'png' ? 'image/png' : 'image/jpeg';
}

/**
 * Hook adaptador de la cámara (SPEC 13): el ÚNICO módulo de `src/` que
 * importa `expo-camera`.
 *
 * La mecánica del dispositivo vive aquí —permiso, visor, readiness y
 * captura— y la presentación solo consume esta superficie:
 *
 * - Pide el permiso al montar, antes de mostrar el visor; solo la
 *   acción explícita de reintentar puede volver a preguntar.
 * - Expone el componente `CameraView` sin estilar: el encuadre, el
 *   encabezado y el obturador del prototipo son decisión de la
 *   presentación.
 * - `isReady` se alimenta de `onCameraReady`: `takePicture` exige esa
 *   señal porque en nativo capturar antes de tiempo lanza error.
 * - Un fallo de montaje (`onMountError`, p. ej. sin cámara disponible
 *   en web) queda como estado, nunca como excepción sin capturar.
 */
export function useReceiptCamera() {
  const [permission, requestPermission] = useCameraPermissions();
  const [isAskingPermission, setIsAskingPermission] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [mountError, setMountError] = useState<CameraMountError | null>(null);
  const cameraRef = useRef<CameraView | null>(null);
  const autoAsked = useRef(false);

  /** Pide el permiso con estado visible de «preguntando». */
  async function askPermission(): Promise<PermissionResponse> {
    setIsAskingPermission(true);
    try {
      return await requestPermission();
    } finally {
      setIsAskingPermission(false);
    }
  }

  useEffect(() => {
    // Pide el permiso una sola vez por montaje (SPEC 13: «antes de
    // mostrar el visor»). `autoAsked` evita bucles: en web el estado
    // DENIED mantiene `canAskAgain: true` y cada petición devuelve un
    // objeto nuevo.
    if (autoAsked.current || permission === null) {
      return;
    }
    autoAsked.current = true;
    if (!permission.granted && permission.canAskAgain) {
      void askPermission();
    }
  }, [permission]);

  async function takePicture(): Promise<CapturedReceiptImage> {
    const view = cameraRef.current;
    if (view === null || !isReady) {
      throw new Error('La cámara no está lista para capturar.');
    }
    const picture = await view.takePictureAsync();
    return {
      sourceUri: picture.uri,
      width: picture.width,
      height: picture.height,
      mimeType: mimeTypeOfPicture(picture),
    };
  }

  function handleCameraReady(): void {
    setIsReady(true);
  }

  function handleMountError(event: CameraMountError): void {
    setMountError(event);
  }

  /** Reinicia la sesión del visor (reintento tras un fallo de montaje). */
  function resetSession(): void {
    setIsReady(false);
    setMountError(null);
  }

  return {
    /** Componente del visor; la presentación lo estila y le pasa los callbacks. */
    CameraView,
    /** Ref hacia la instancia de `CameraView` (para `takePicture`). */
    cameraRef,
    permission,
    askPermission,
    isAskingPermission,
    isReady,
    mountError,
    takePicture,
    handleCameraReady,
    handleMountError,
    resetSession,
  };
}

export type ReceiptCamera = ReturnType<typeof useReceiptCamera>;
