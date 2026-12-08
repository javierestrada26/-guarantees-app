import { useMutation } from '@tanstack/react-query';

import { useDependencies } from '@/shared/presentation/providers/dependencies';

/**
 * Lee un recibo con el OCR real (SPEC 13): el adaptador de plataforma
 * extrae el texto y el parser puro devuelve solo los campos que pudo
 * leer. El error llega como `ReceiptReadingError`, ya traducido.
 */
export function useReadReceipt() {
  const { readReceipt } = useDependencies();

  return useMutation({
    mutationFn: (imageUri: string) => readReceipt.execute(imageUri),
  });
}
