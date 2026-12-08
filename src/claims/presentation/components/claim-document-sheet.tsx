import { Text, View } from 'react-native';

import { AppButton } from '@/shared/presentation/components/app-button';
import { AppSheet } from '@/shared/presentation/components/app-sheet';
import { AppFonts } from '@/shared/presentation/constants/theme';
import { formatIsoDate, formatMoney } from '@/shared/presentation/utils/format';
import { useAppTheme } from '@/shared/presentation/providers/app-theme-provider';
import { useToday } from '@/shared/presentation/hooks/use-today';
import { getWarrantyStatus } from '@/warranties/domain/entities/warranty.entity';
import { WarrantyStatusLabels } from '@/shared/presentation/constants/theme';
import type { PurchaseDetails } from '@/products/application/use-cases/get-purchase-details.use-case';
import { useAppUiStore } from '@/shared/presentation/stores/app-ui.store';
import { useExportClaimDocument } from '@/claims/presentation/hooks/use-export-claim-document';

/** Fila etiqueta/valor del documento, en Geist Mono 10.5. */
function PaperRow({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 14 }}>
      <Text style={{ fontFamily: AppFonts.mono400, fontSize: 10.5, color: '#6E6A60', width: 92 }}>
        {label}
      </Text>
      <Text style={{ fontFamily: AppFonts.mono400, fontSize: 10.5, color: '#1B1A17', flex: 1 }}>
        {value}
      </Text>
    </View>
  );
}

/** Miniatura del anexo (54×72), como el prototipo. */
function AnnexThumbnail() {
  return (
    <View
      style={{
        width: 54,
        height: 72,
        backgroundColor: '#F7F5EF',
        borderWidth: 1,
        borderColor: '#E5E2DA',
        paddingVertical: 6,
        paddingHorizontal: 5,
        gap: 3,
      }}>
      <View style={{ height: 3, backgroundColor: '#BBBBBB' }} />
      <View style={{ height: 2, backgroundColor: '#DDDDDD', width: '70%' }} />
      <View style={{ height: 2, backgroundColor: '#DDDDDD' }} />
    </View>
  );
}

/**
 * Hoja del documento de reclamo (SPEC 11, entrega real en SPEC 13):
 * vista previa en papel blanco de la «Solicitud de garantía» y el botón
 * Compartir PDF, que genera el documento con `GenerateClaimDocumentUseCase`
 * y lo entrega con el puerto de plataforma —share sheet de PDF en nativo,
 * impresión del navegador en web. Sin simulaciones.
 */
export function ClaimDocumentSheet({ details }: { readonly details: PurchaseDetails }) {
  const { colors } = useAppTheme();
  const sheet = useAppUiStore((state) => state.sheet);
  const closeSheet = useAppUiStore((state) => state.closeSheet);
  const showToast = useAppUiStore((state) => state.showToast);
  const today = useToday();
  const exportDocument = useExportClaimDocument();

  const lastWarranty = details.warranties[details.warranties.length - 1];
  const coverage = details.warranties.map((warranty) => `${warranty.durationMonths}m`).join(' + ');
  const statusLabel =
    lastWarranty !== undefined
      ? WarrantyStatusLabels[getWarrantyStatus(lastWarranty, details.today, details.expiringThresholdDays)]
      : '';

  const handleShare = () => {
    exportDocument.mutate(details.product.id, {
      onSuccess: (document) => {
        closeSheet();
        showToast(`${document.fileName} listo`);
      },
      onError: (error) => {
        showToast(error instanceof Error ? error.message : 'No se pudo generar el documento');
      },
    });
  };

  return (
    <AppSheet visible={sheet === 'claim-document'} onClose={closeSheet}>
      <Text style={{ fontFamily: AppFonts.display700, fontSize: 24, color: colors.text }}>
        Documento de reclamo
      </Text>

      {/* El papel es blanco en ambos temas: es un documento imprimible. */}
      <View
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: 6,
          shadowColor: '#1B1A17',
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.12,
          shadowRadius: 18,
          elevation: 6,
          paddingVertical: 20,
          paddingHorizontal: 18,
          gap: 12,
        }}>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            borderBottomWidth: 2,
            borderBottomColor: '#1B1A17',
            paddingBottom: 8,
          }}>
          <Text style={{ fontFamily: AppFonts.display700, fontSize: 15, color: '#1B1A17' }}>
            Solicitud de garantía
          </Text>
          <Text style={{ fontFamily: AppFonts.mono400, fontSize: 9, color: '#1B1A17' }}>
            {formatIsoDate(today)}
          </Text>
        </View>

        <View style={{ gap: 5 }}>
          <PaperRow label="Producto" value={details.product.name} />
          <PaperRow label="Tienda" value={details.store?.name ?? 'Sin tienda'} />
          <PaperRow
            label="Fecha compra"
            value={formatIsoDate(details.product.purchaseDate)}
          />
          <PaperRow
            label="Precio"
            value={
              details.product.purchasePrice !== undefined
                ? formatMoney(details.product.purchasePrice)
                : '—'
            }
          />
          <PaperRow
            label="Garantía hasta"
            value={
              lastWarranty !== undefined
                ? `${formatIsoDate(lastWarranty.endDate)} (${statusLabel})`
                : '—'
            }
          />
          <PaperRow label="Cobertura" value={coverage} />
        </View>

        <View
          style={{
            flexDirection: 'row',
            gap: 10,
            alignItems: 'flex-end',
            borderTopWidth: 1,
            borderTopColor: '#EEEEEE',
            paddingTop: 10,
          }}>
          <AnnexThumbnail />
          <Text style={{ fontFamily: AppFonts.mono400, fontSize: 9, color: '#6E6A60' }}>
            {details.receipt !== null
              ? `Anexo: ${details.receipt.fileName}`
              : 'Sin recibo adjunto'}
          </Text>
        </View>
      </View>

      <AppButton
        variant="primary"
        label="Compartir PDF"
        onPress={handleShare}
        disabled={exportDocument.isPending}
        style={{ height: 52 }}
      />
    </AppSheet>
  );
}
