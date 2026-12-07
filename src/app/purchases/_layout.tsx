import { Slot } from 'expo-router';

/**
 * Layout passthrough de `/purchases`: tanto el listado como el flujo de
 * alta comparten la ruta de pestaña, pero cada uno es una pantalla completa.
 */
export default function PurchasesLayout() {
  return <Slot />;
}
