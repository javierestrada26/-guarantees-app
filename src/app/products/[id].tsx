import { useLocalSearchParams } from 'expo-router';

import { PurchaseDetails } from '@/products/presentation/components/purchase-details';

/** Ruta delgada: `/products/[id]` → Detalle de compra (SPEC 11). */
export default function ProductDetailRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();

  return <PurchaseDetails productId={id} />;
}
