import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { addMonths, type IsoDate } from '@/shared/domain/value-objects/iso-date.vo';
import { AppButton } from '@/shared/presentation/components/app-button';
import { AppSegmentedControl } from '@/shared/presentation/components/app-segmented-control';
import { AppSheet } from '@/shared/presentation/components/app-sheet';
import { AppTextInput } from '@/shared/presentation/components/app-text-input';
import { AppFonts } from '@/shared/presentation/constants/theme';
import { formatIsoDate } from '@/shared/presentation/utils/format';
import { useAppTheme } from '@/shared/presentation/providers/app-theme-provider';
import { useExtendProductWarranty } from '@/warranties/presentation/hooks/use-extend-product-warranty';
import type { ExtendWarrantyKind } from '@/warranties/application/use-cases/extend-product-warranty.use-case';
import { useAppUiStore } from '@/shared/presentation/stores/app-ui.store';

const KIND_OPTIONS = [
  { label: 'Meses extra', value: 'store' as const },
  { label: 'Segunda póliza', value: 'extended' as const },
];

/** Meses rápidos de la hoja (chips +N del prototipo). */
const MONTH_OPTIONS = [3, 6, 12, 24] as const;

export interface ExtendWarrantySheetProps {
  readonly productId: string;
  /** Fin de la última garantía; alimenta la vista previa del nuevo vencimiento. */
  readonly currentEndDate: IsoDate | undefined;
}

/** Chip +N en Geist Mono (radios 10, altura 42). */
function MonthChip({
  label,
  active,
  onPress,
}: {
  readonly label: string;
  readonly active: boolean;
  readonly onPress: () => void;
}) {
  const { colors } = useAppTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.monthChip,
        {
          backgroundColor: active ? colors.text : colors.surface,
          borderColor: active ? colors.text : colors.borderStrong,
        },
        pressed ? { opacity: 0.85 } : null,
      ]}>
      <Text
        style={{
          fontFamily: AppFonts.mono500,
          fontSize: 14,
          color: active ? colors.background : colors.textStrong,
        }}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * Hoja de extensión de garantía (SPEC 11): meses extra (`store`) o segunda
 * póliza (`extended`), con las validaciones del prototipo (1–60 meses y
 * proveedor obligatorio para póliza) y los errores del caso de uso en
 * línea, sin cerrar la hoja.
 */
export function ExtendWarrantySheet({ productId, currentEndDate }: ExtendWarrantySheetProps) {
  const { colors } = useAppTheme();
  const sheet = useAppUiStore((state) => state.sheet);
  const closeSheet = useAppUiStore((state) => state.closeSheet);
  const showToast = useAppUiStore((state) => state.showToast);
  const extendWarranty = useExtendProductWarranty();

  const [kind, setKind] = useState<ExtendWarrantyKind>('store');
  const [months, setMonths] = useState<number>(12);
  const [provider, setProvider] = useState('');
  const [error, setError] = useState<string | null>(null);

  const visible = sheet === 'extend';

  // Al abrirse, la hoja arranca en su estado inicial (igual que el prototipo).
  useEffect(() => {
    if (visible) {
      setKind('store');
      setMonths(12);
      setProvider('');
      setError(null);
    }
  }, [visible]);

  const handleApply = () => {
    // Validaciones de la hoja: el rango 1–60 y el proveedor de la póliza.
    if (!Number.isInteger(months) || months < 1 || months > 60) {
      setError('Entre 1 y 60 meses');
      return;
    }
    if (kind === 'extended' && provider.trim().length === 0) {
      setError('Indica la aseguradora o tienda');
      return;
    }
    setError(null);
    extendWarranty.mutate(
      {
        productId,
        kind,
        months,
        ...(kind === 'extended' ? { provider } : {}),
      },
      {
        onSuccess: () => {
          closeSheet();
          showToast(`Garantía extendida ${months} meses`);
        },
        onError: (mutationError) => {
          // Póliza duplicada y demás reglas del caso de uso, en línea.
          setError(
            mutationError instanceof Error
              ? mutationError.message
              : 'No se pudo extender la garantía',
          );
        },
      },
    );
  };

  return (
    <AppSheet visible={visible} onClose={closeSheet}>
      <Text style={{ fontFamily: AppFonts.display700, fontSize: 24, color: colors.text }}>
        Extender garantía
      </Text>

      <AppSegmentedControl
        options={KIND_OPTIONS}
        value={kind}
        onChange={(value) => {
          setKind(value);
          setError(null);
        }}
      />

      {kind === 'extended' ? (
        <View style={{ gap: 6 }}>
          <Text
            style={{ fontFamily: AppFonts.sans500, fontSize: 13, color: colors.textStrong }}>
            Aseguradora o tienda
          </Text>
          <AppTextInput
            placeholder="Ej. Garantía Extendida Falabella"
            value={provider}
            onChangeText={(value) => {
              setProvider(value);
              setError(null);
            }}
          />
        </View>
      ) : null}

      <View style={{ gap: 8 }}>
        <Text
          style={{ fontFamily: AppFonts.sans500, fontSize: 13, color: colors.textStrong }}>
          Meses adicionales
        </Text>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {MONTH_OPTIONS.map((option) => (
            <MonthChip
              key={option}
              label={`+${option}`}
              active={months === option}
              onPress={() => {
                setMonths(option);
                setError(null);
              }}
            />
          ))}
        </View>
      </View>

      <Text
        style={{ fontFamily: AppFonts.mono400, fontSize: 13, color: colors.textStrong }}>
        {currentEndDate !== undefined
          ? `Nuevo vencimiento: ${formatIsoDate(addMonths(currentEndDate, months))}`
          : ''}
      </Text>

      {error !== null ? (
        <Text style={{ fontFamily: AppFonts.sans400, fontSize: 13, color: colors.danger }}>
          {error}
        </Text>
      ) : null}

      <AppButton
        variant="primary"
        label="Agregar extensión"
        onPress={handleApply}
        disabled={extendWarranty.isPending}
        style={{ height: 52 }}
      />
    </AppSheet>
  );
}

const styles = StyleSheet.create({
  monthChip: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
