import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { addMonths } from '@/shared/domain/value-objects/iso-date.vo';
import { createMoney } from '@/shared/domain/value-objects/money.vo';
import { useCategories } from '@/categories/presentation/hooks/use-categories';
import { getCategoryCode } from '@/categories/presentation/utils/category-code';
import { useSettings } from '@/settings/presentation/hooks/use-settings';
import { AppButton } from '@/shared/presentation/components/app-button';
import { AppTextInput } from '@/shared/presentation/components/app-text-input';
import { AppFonts, rgbaFromHex } from '@/shared/presentation/constants/theme';
import { formatIsoDate, formatMoney } from '@/shared/presentation/utils/format';
import { useAppTheme } from '@/shared/presentation/providers/app-theme-provider';
import { useToday } from '@/shared/presentation/hooks/use-today';
import { useRegisterPurchase } from '@/products/presentation/hooks/use-register-purchase';
import { useReceiptCamera, type CapturedReceiptImage } from '@/products/infrastructure/camera/use-receipt-camera';
import { validatePurchaseForm } from '@/products/presentation/utils/validate-purchase-form';
import {
  DEMO_OCR_RECEIPTS,
  READING_DURATION_MS,
  type DemoOcrReceipt,
} from '@/products/presentation/constants/demo-receipts';
import type { Category } from '@/categories/domain/entities/category.entity';
import { usePurchaseFormStore } from '@/products/presentation/stores/purchase-form.store';
import { useAppUiStore } from '@/shared/presentation/stores/app-ui.store';
import { useDependencies } from '@/shared/presentation/providers/dependencies';

/** Fondos de los tiles de la galería, igual que el prototipo. */
const GALLERY_TILE_BACKGROUNDS = [
  '#6B6458',
  '#8A8172',
  '#4F4A42',
  '#A39886',
  '#5E584E',
  '#7A7265',
  '#94897A',
  '#565047',
  '#837A6C',
] as const;

const MONTH_CHIP_OPTIONS = [6, 12, 24, 36] as const;

/**
 * Nombre legible y único para la captura (SPEC 13): la unicidad en disco
 * la garantiza `FileStorage` con su id; este nombre es el metadato que
 * ve el usuario en detalles y documentos.
 */
function captureFileName(mimeType: string): string {
  const extension = mimeType === 'image/png' ? 'png' : 'jpg';
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `recibo-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.${extension}`;
}

/** Recibo simulado de la cámara y de la lectura. */
function MockReceipt({
  receipt,
  width,
  height,
}: {
  readonly receipt: DemoOcrReceipt;
  readonly width: number;
  readonly height: number;
}) {
  return (
    <View
      style={{
        width,
        height,
        backgroundColor: '#F7F5EF',
        transform: [{ rotate: '-4deg' }],
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.5,
        shadowRadius: 30,
        elevation: 10,
        paddingVertical: 16,
        paddingHorizontal: 14,
        gap: 7,
      }}>
      <Text
        style={{
          fontFamily: AppFonts.mono500,
          fontSize: 12,
          color: '#333333',
          textAlign: 'center',
        }}>
        {receipt.store}
      </Text>
      <Text
        style={{
          fontFamily: AppFonts.mono400,
          fontSize: 9,
          color: '#777777',
          textAlign: 'center',
        }}>
        {formatIsoDate(receipt.date)}
      </Text>
      <View style={{ borderTopWidth: 1, borderTopColor: '#AAAAAA', borderStyle: 'dashed' }} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ fontFamily: AppFonts.mono500, fontSize: 9, color: '#333333' }}>
          {receipt.item}
        </Text>
        <Text style={{ fontFamily: AppFonts.mono500, fontSize: 9, color: '#333333' }}>
          {formatMoney(createMoney(receipt.total * 100, 'CLP'))}
        </Text>
      </View>
      <View style={{ height: 3, backgroundColor: '#E3E0D8', width: '80%' }} />
      <View style={{ height: 3, backgroundColor: '#E3E0D8', width: '60%' }} />
      <View style={{ marginTop: 'auto', borderTopWidth: 1, borderTopColor: '#AAAAAA', borderStyle: 'dashed', paddingTop: 6, flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ fontFamily: AppFonts.mono500, fontSize: 11, color: '#333333' }}>
          TOTAL
        </Text>
        <Text style={{ fontFamily: AppFonts.mono500, fontSize: 11, color: '#333333' }}>
          {formatMoney(createMoney(receipt.total * 100, 'CLP'))}
        </Text>
      </View>
    </View>
  );
}

/** Papelito girado dentro de un tile de la galería. */
function GalleryTilePaper({ rotation }: { readonly rotation: number }) {
  return (
    <View
      style={{
        width: '46%',
        height: '72%',
        backgroundColor: '#F7F5EF',
        transform: [{ rotate: `${rotation}deg` }],
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.25,
        shadowRadius: 8,
        elevation: 4,
        paddingVertical: 6,
        paddingHorizontal: 5,
        gap: 3,
      }}>
      <View style={{ height: 3, backgroundColor: '#BBBBBB' }} />
      <View style={{ height: 2, backgroundColor: '#DDDDDD', width: '70%' }} />
      <View style={{ height: 2, backgroundColor: '#DDDDDD' }} />
      <View style={{ height: 2, backgroundColor: '#DDDDDD', width: '50%' }} />
    </View>
  );
}

/** Etiqueta de sección de la hoja de origen. */
function CancelGhost({ onPress, color }: { readonly onPress: () => void; readonly color: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Cancelar"
      onPress={onPress}
      style={({ pressed }) => [styles.cancelGhost, pressed ? { opacity: 0.7 } : null]}>
      <Text style={{ fontFamily: AppFonts.sans400, fontSize: 15, color }}>Cancelar</Text>
    </Pressable>
  );
}

/**
 * Paso 1: origen. Cámara, galería o entrada manual.
 */
function SourceStep({
  onCamera,
  onGallery,
  onManual,
  onClose,
}: {
  readonly onCamera: () => void;
  readonly onGallery: () => void;
  readonly onManual: () => void;
  readonly onClose: () => void;
}) {
  const { colors } = useAppTheme();

  return (
    <View style={[styles.fullHeight, { backgroundColor: colors.background }, styles.sourcePadding]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text
          style={{
            fontFamily: AppFonts.display700,
            fontSize: 28,
            color: colors.text,
            letterSpacing: -0.56,
          }}>
          Nueva compra
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          onPress={onClose}
          style={({ pressed }) => [
            styles.closeButton,
            { backgroundColor: colors.selected },
            pressed ? { opacity: 0.8 } : null,
          ]}>
          <Text style={{ fontFamily: AppFonts.sans400, fontSize: 16, color: colors.text }}>✕</Text>
        </Pressable>
      </View>

      <Text style={{ fontFamily: AppFonts.sans400, fontSize: 15, color: colors.textStrong }}>
        Toma una foto del recibo y la leemos por ti: tienda, fecha y total.
      </Text>

      <AppButton
        variant="primary"
        label="Cámara"
        sublabel="Fotografía el recibo ahora"
        displayLabel
        align="left"
        onPress={onCamera}
      />
      <AppButton
        variant="outline"
        label="Galería"
        sublabel="Elige una foto guardada"
        displayLabel
        align="left"
        onPress={onGallery}
      />
      <AppButton
        variant="ghost"
        label="Ingresar a mano, sin recibo"
        onPress={onManual}
        style={{ paddingVertical: 12 }}
      />
    </View>
  );
}

/**
 * Paso 2: cámara real (SPEC 13). El visor es `expo-camera` consumido a
 * través del hook adaptador de infraestructura; el encuadre, el
 * encabezado y el obturador son los del prototipo. El permiso se pide
 * al entrar; si se deniega, el estado de rechazo ofrece reintentar sin
 * bloquear nunca el ingreso manual.
 */
function CameraStep({
  onCancel,
  onCapture,
}: {
  readonly onCancel: () => void;
  readonly onCapture: (image: CapturedReceiptImage) => void;
}) {
  const camera = useReceiptCamera();
  const [viewAttempt, setViewAttempt] = useState(0);
  const [capturing, setCapturing] = useState(false);
  const showToast = useAppUiStore((state) => state.showToast);

  const permissionGranted = camera.permission?.granted === true;
  const waitingForPermission = camera.permission === null || camera.isAskingPermission;
  const shutterDisabled = !camera.isReady || capturing;

  const handleRetry = () => {
    if (camera.mountError !== null) {
      // Permiso concedido pero el visor no arrancó: reintentar es
      // remontar la sesión de cámara, no volver a pedir el permiso.
      camera.resetSession();
      setViewAttempt((attempt) => attempt + 1);
      return;
    }
    void camera.askPermission();
  };

  const handleShutter = async () => {
    if (shutterDisabled) {
      return;
    }
    setCapturing(true);
    try {
      const image = await camera.takePicture();
      onCapture(image);
    } catch {
      // Captura fallida: el visor sigue abierto para reintentar.
      setCapturing(false);
      showToast('No pudimos tomar la foto; inténtalo de nuevo');
    }
  };

  return (
    <View style={[styles.fullHeight, { backgroundColor: '#111111' }]}>
      <View style={styles.cameraHeader}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancelar"
          onPress={onCancel}
          style={({ pressed }) => [
            styles.cameraCancelButton,
            pressed ? { opacity: 0.8 } : null,
          ]}>
          <Text style={{ fontFamily: AppFonts.sans400, fontSize: 14, color: '#FFFFFF' }}>
            Cancelar
          </Text>
        </Pressable>
        <Text style={{ fontFamily: AppFonts.mono500, fontSize: 12, color: '#BBBBBB' }}>
          Encuadra el recibo
        </Text>
      </View>

      <View style={styles.viewfinder}>
        {permissionGranted ? (
          <>
            <camera.CameraView
              key={viewAttempt}
              ref={camera.cameraRef}
              style={styles.cameraPreview}
              facing="back"
              onCameraReady={camera.handleCameraReady}
              onMountError={camera.handleMountError}
            />
            <View style={styles.viewfinderBorder} />
          </>
        ) : waitingForPermission ? (
          <Text style={styles.cameraPendingText}>Esperando el permiso de cámara…</Text>
        ) : (
          <View style={styles.cameraDenied}>
            <Text style={styles.cameraDeniedTitle}>
              {camera.mountError !== null ? 'No pudimos abrir la cámara' : 'Sin acceso a la cámara'}
            </Text>
            <Text style={styles.cameraDeniedText}>
              {camera.mountError !== null
                ? 'Revisa que la cámara del dispositivo funcione y reintenta.'
                : 'Activa el permiso para fotografiar tus recibos.'}
            </Text>
            <AppButton variant="primary" label="Reintentar" onPress={handleRetry} />
          </View>
        )}
      </View>

      {permissionGranted ? (
        <View style={styles.shutterRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tomar foto"
            disabled={shutterDisabled}
            onPress={() => {
              void handleShutter();
            }}
            style={({ pressed }) => [
              styles.shutter,
              shutterDisabled ? { opacity: 0.4 } : null,
              pressed && !shutterDisabled ? { opacity: 0.8 } : null,
            ]}>
            <View style={styles.shutterInner} />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

/**
 * Paso 3: galería simulada. Nueve tiles; cada uno cicla los tres recibos.
 */
function GalleryStep({ onCancel, onPick }: {
  readonly onCancel: () => void;
  readonly onPick: (index: number) => void;
}) {
  const { colors } = useAppTheme();

  return (
    <View style={[styles.fullHeight, { backgroundColor: colors.background }, styles.galleryPadding]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <CancelGhost onPress={onCancel} color={colors.primary} />
        <Text style={{ fontFamily: AppFonts.display600, fontSize: 17, color: colors.text }}>
          Fotos recientes
        </Text>
        <View style={{ width: 60 }} />
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
        {GALLERY_TILE_BACKGROUNDS.map((background, index) => (
          <Pressable
            key={index}
            accessibilityRole="button"
            accessibilityLabel={`Foto ${index + 1}`}
            onPress={() => onPick(index)}
            style={({ pressed }) => [
              styles.galleryTile,
              { backgroundColor: background },
              pressed ? { opacity: 0.85 } : null,
            ]}>
            <GalleryTilePaper rotation={(index * 7) % 11 - 5} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/**
 * Paso 4: lectura simulada. Escaneo animado durante 1700 ms y salto al
 * formulario con los campos detectados.
 */
function ReadingStep({
  receipt,
  onComplete,
}: {
  readonly receipt: DemoOcrReceipt;
  readonly onComplete: () => void;
}) {
  const { colors } = useAppTheme();
  const scan = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(scan, { toValue: 1, duration: 1100, useNativeDriver: false }),
        Animated.timing(scan, { toValue: 0, duration: 1100, useNativeDriver: false }),
      ]),
    );
    animation.start();
    const timer = setTimeout(onComplete, READING_DURATION_MS);
    return () => {
      animation.stop();
      clearTimeout(timer);
    };
    // La lectura se dispara una sola vez por paso.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const translateY = scan.interpolate({
    inputRange: [0, 1],
    outputRange: [280 * 0.08, 280 * 0.88],
  });

  return (
    <View style={[styles.fullHeight, { backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', gap: 26, padding: 40 }]}>
      <View>
        <MockReceipt receipt={receipt} width={180} height={280} />
        <Animated.View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 0,
            height: 2,
            backgroundColor: colors.primary,
            shadowColor: colors.primary,
            shadowOffset: { width: 0, height: 0 },
            shadowOpacity: 0.5,
            shadowRadius: 14,
            transform: [{ translateY }],
          }}
        />
      </View>
      <View style={{ alignItems: 'center', gap: 6 }}>
        <Text style={{ fontFamily: AppFonts.display600, fontSize: 20, color: colors.text }}>
          Leyendo el recibo…
        </Text>
        <Text style={{ fontFamily: AppFonts.mono400, fontSize: 12, color: colors.textSecondary }}>
          Extrayendo tienda, fecha y total
        </Text>
      </View>
    </View>
  );
}

/** Chip de categoría del formulario (activo sobre `text`). */
function FormChip({
  label,
  active,
  onPress,
  mono,
}: {
  readonly label: string;
  readonly active: boolean;
  readonly onPress: () => void;
  readonly mono?: boolean;
}) {
  const { colors } = useAppTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.formChip,
        {
          backgroundColor: active ? colors.text : colors.surface,
          borderColor: active ? colors.text : colors.borderStrong,
        },
        mono ? { flex: 1 } : null,
        pressed ? { opacity: 0.85 } : null,
      ]}>
      <Text
        style={{
          fontFamily: mono ? AppFonts.mono500 : AppFonts.sans400,
          fontSize: mono ? 13 : 13,
          color: active ? colors.background : colors.textStrong,
        }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Campo de texto del formulario con etiqueta, DETECTADO y error. */
function FormField({
  label,
  value,
  placeholder,
  detected,
  error,
  onChangeText,
  inputMode,
}: {
  readonly label: string;
  readonly value: string;
  readonly placeholder: string;
  readonly detected: boolean;
  readonly error: string | undefined;
  readonly onChangeText: (value: string) => void;
  readonly inputMode?: 'text' | 'numeric';
}) {
  const { colors } = useAppTheme();

  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ fontFamily: AppFonts.sans500, fontSize: 13, color: colors.textStrong }}>
          {label}
        </Text>
        {detected ? (
          <Text style={{ fontFamily: AppFonts.mono500, fontSize: 10, color: colors.primary }}>
            DETECTADO
          </Text>
        ) : null}
      </View>
      <AppTextInput
        placeholder={placeholder}
        placeholderTextColor={colors.textSecondary}
        value={value}
        onChangeText={onChangeText}
        inputMode={inputMode}
        state={error !== undefined ? 'error' : detected ? 'detected' : 'default'}
      />
      {error !== undefined ? (
        <Text style={{ fontFamily: AppFonts.sans400, fontSize: 12.5, color: colors.danger }}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * Paso 5: formulario de alta, manual o con datos detectados.
 */
function FormStep({ categories }: { readonly categories: readonly Category[] }) {
  const { colors } = useAppTheme();
  const today = useToday();
  const form = usePurchaseFormStore();
  const settingsQuery = useSettings();
  const register = useRegisterPurchase();
  const closeFlow = usePurchaseFormStore((state) => state.closeFlow);
  const showToast = useAppUiStore((state) => state.showToast);

  const fields = form.fields;
  const errors = fields.errors as Partial<Record<keyof typeof fields, string>>;
  const hasDetected = fields.detected.store || fields.detected.date || fields.detected.price;

  const handleSave = () => {
    const validation = validatePurchaseForm(fields, today);
    if (Object.keys(validation).length > 0) {
      form.setErrors(validation);
      return;
    }
    const price = Number(String(fields.price).replace(/\D/g, ''));
    register.mutate(
      {
        productName: fields.productName.trim(),
        storeName: fields.storeName.trim(),
        categoryId: fields.categoryId ?? '',
        purchaseDate: fields.purchaseDate,
        purchasePrice: createMoney(
          price * 100,
          settingsQuery.data?.currency ?? 'CLP',
        ),
        warrantyMonths: fields.months,
        ...(fields.hasReceipt && form.receiptFile !== null
          ? { receipt: form.receiptFile }
          : {}),
      },
      {
        onSuccess: (result) => {
          closeFlow();
          router.replace({ pathname: '/products/[id]', params: { id: result.productId } });
          showToast(
            `Compra guardada · vence el ${formatIsoDate(addMonths(fields.purchaseDate, fields.months))}`,
          );
        },
      },
    );
  };

  const preview =
    /^\d{4}-\d{2}-\d{2}$/.test(fields.purchaseDate) && fields.months > 0
      ? `Cubierta hasta el ${formatIsoDate(addMonths(fields.purchaseDate, fields.months))}`
      : 'Indica la fecha para calcular el vencimiento';

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingTop: 62, paddingBottom: 40, paddingHorizontal: 20, gap: 16 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancelar"
          onPress={() => {
            closeFlow();
            router.back();
          }}
          style={({ pressed }) => (pressed ? { opacity: 0.7 } : null)}>
          <Text style={{ fontFamily: AppFonts.sans400, fontSize: 15, color: colors.textStrong }}>
            Cancelar
          </Text>
        </Pressable>
        <Text style={{ fontFamily: AppFonts.display600, fontSize: 17, color: colors.text }}>
          Registrar compra
        </Text>
        <View style={{ width: 60 }} />
      </View>

      {hasDetected ? (
        <View
          style={{
            backgroundColor: colors.primarySoft,
            borderRadius: 14,
            paddingVertical: 11,
            paddingHorizontal: 13,
          }}>
          <Text style={{ fontFamily: AppFonts.sans400, fontSize: 13, color: colors.primary }}>
            Detectamos tienda, fecha y total en el recibo. Revisa y completa el producto.
          </Text>
        </View>
      ) : null}

      <FormField
        label="Producto"
        placeholder="Ej. Hervidor eléctrico"
        value={fields.productName}
        detected={false}
        error={errors.productName}
        onChangeText={form.setProductName}
      />
      <FormField
        label="Tienda"
        placeholder="Ej. Falabella"
        value={fields.storeName}
        detected={fields.detected.store}
        error={errors.storeName}
        onChangeText={form.setStoreName}
      />
      <FormField
        label="Fecha de compra"
        placeholder="AAAA-MM-DD"
        value={fields.purchaseDate}
        detected={fields.detected.date}
        error={errors.purchaseDate}
        onChangeText={form.setPurchaseDate}
      />
      <FormField
        label="Precio"
        placeholder="0"
        value={fields.price}
        detected={fields.detected.price}
        error={errors.price}
        onChangeText={form.setPrice}
        inputMode="numeric"
      />

      <View style={{ gap: 8 }}>
        <Text style={{ fontFamily: AppFonts.sans500, fontSize: 13, color: colors.textStrong }}>
          Categoría
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {categories.map((category) => (
            <FormChip
              key={category.id}
              label={category.name}
              active={fields.categoryId === category.id}
              onPress={() =>
                form.setCategory(fields.categoryId === category.id ? null : category.id)
              }
            />
          ))}
        </View>
        {errors.categoryId !== undefined ? (
          <Text style={{ fontFamily: AppFonts.sans400, fontSize: 12.5, color: colors.danger }}>
            {errors.categoryId}
          </Text>
        ) : null}
      </View>

      <View style={{ gap: 8 }}>
        <Text style={{ fontFamily: AppFonts.sans500, fontSize: 13, color: colors.textStrong }}>
          Meses de garantía
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Menos meses"
            onPress={form.decrementMonths}
            style={({ pressed }) => [
              styles.stepperButton,
              {
                backgroundColor: colors.surface,
                borderColor: rgbaFromHex(colors.text, 0.15),
              },
              pressed ? { opacity: 0.7 } : null,
            ]}>
            <Text style={{ fontFamily: AppFonts.sans400, fontSize: 20, color: colors.text }}>−</Text>
          </Pressable>
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 4 }}>
            <Text style={{ fontFamily: AppFonts.mono500, fontSize: 22, color: colors.text }}>
              {fields.months}
            </Text>
            <Text style={{ fontFamily: AppFonts.sans400, fontSize: 13, color: colors.textSecondary }}>
              meses
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Más meses"
            onPress={form.incrementMonths}
            style={({ pressed }) => [
              styles.stepperButton,
              {
                backgroundColor: colors.surface,
                borderColor: rgbaFromHex(colors.text, 0.15),
              },
              pressed ? { opacity: 0.7 } : null,
            ]}>
            <Text style={{ fontFamily: AppFonts.sans400, fontSize: 20, color: colors.text }}>+</Text>
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {MONTH_CHIP_OPTIONS.map((option) => (
            <FormChip
              key={option}
              label={`${option}m`}
              active={fields.months === option}
              onPress={() => form.setMonths(option)}
              mono
            />
          ))}
        </View>
        <Text style={{ fontFamily: AppFonts.mono400, fontSize: 12, color: colors.textSecondary }}>
          {preview}
        </Text>
        {errors.months !== undefined ? (
          <Text style={{ fontFamily: AppFonts.sans400, fontSize: 12.5, color: colors.danger }}>
            {errors.months}
          </Text>
        ) : null}
      </View>

      <AppButton
        variant="primary"
        label="Guardar compra"
        onPress={handleSave}
        disabled={register.isPending}
        style={{ marginTop: 6 }}
      />
    </ScrollView>
  );
}

/**
 * Pantalla Nueva compra (SPEC 11, cámara real en SPEC 13): origen,
 * cámara `expo-camera` con permisos y estado de rechazo, galería
 * simulada (hasta el Paso 4), lectura simulada de 1700 ms (hasta el
 * Paso 6) y formulario (manual o detectado). El recibo capturado se
 * guarda con `FileStorage` y acompaña al alta con sus metadatos reales.
 * El estado del paso y del formulario vive en el store efímero; el
 * guardado lo hace `RegisterPurchaseUseCase` en una transacción.
 */
export function NewPurchaseFlow() {
  const form = usePurchaseFormStore();
  const settingsQuery = useSettings();
  const categoriesQuery = useCategories();
  const today = useToday();
  const { fileStorage } = useDependencies();
  const showToast = useAppUiStore((state) => state.showToast);
  const [receipt, setReceipt] = useState<DemoOcrReceipt>(DEMO_OCR_RECEIPTS[0]!);
  const defaultMonths = settingsQuery.data?.defaultWarrantyMonths ?? 12;

  // Entrar a la ruta abre el flujo; salir lo restablece.
  useEffect(() => {
    usePurchaseFormStore.getState().openFlow();
    return () => {
      usePurchaseFormStore.getState().closeFlow();
    };
  }, []);

  const startReading = (picked: DemoOcrReceipt) => {
    setReceipt(picked);
    usePurchaseFormStore.getState().startReading();
  };

  /**
   * Captura real (SPEC 13): guarda la foto con `FileStorage` —nativo la
   * copia al directorio de documentos, web la guarda en IndexedDB— y la
   * acompaña al alta con sus metadatos. Si el guardado falla, el flujo
   * continúa sin recibo: nunca se bloquea el ingreso (riesgo
   * documentado). La lectura sigue siendo la simulada del prototipo
   * hasta conectar el OCR real.
   */
  const handleCapturedImage = async (image: CapturedReceiptImage) => {
    try {
      const stored = await fileStorage.save({
        sourceUri: image.sourceUri,
        fileName: captureFileName(image.mimeType),
        mimeType: image.mimeType,
      });
      usePurchaseFormStore.getState().setReceiptFile(stored);
    } catch {
      showToast('No pudimos guardar el recibo; puedes continuar sin él');
    }
    startReading(DEMO_OCR_RECEIPTS[0]!);
  };

  const applyDetected = () => {
    usePurchaseFormStore.getState().applyDetectedReceipt({
      storeName: receipt.store[0]! + receipt.store.slice(1).toLowerCase(),
      purchaseDate: receipt.date,
      price: String(receipt.total),
      defaultMonths,
    });
  };

  if (form.source) {
    return (
      <SourceStep
        onCamera={form.goToCamera}
        onGallery={form.goToGallery}
        onManual={() =>
          form.openManualForm({
            today,
            defaultMonths,
          })
        }
        onClose={() => {
          form.closeFlow();
          router.back();
        }}
      />
    );
  }

  if (form.camera) {
    return (
      <CameraStep
        onCancel={form.goToSource}
        onCapture={(image) => {
          void handleCapturedImage(image);
        }}
      />
    );
  }

  if (form.gallery) {
    return (
      <GalleryStep
        onCancel={form.goToSource}
        onPick={(index) => startReading(DEMO_OCR_RECEIPTS[index % 3]!)}
      />
    );
  }

  if (form.reading) {
    return <ReadingStep receipt={receipt} onComplete={applyDetected} />;
  }

  if (form.form) {
    return <FormStep categories={categoriesQuery.data ?? []} />;
  }

  return null;
}

const styles = StyleSheet.create({
  fullHeight: {
    flex: 1,
  },
  sourcePadding: {
    paddingTop: 66,
    paddingHorizontal: 20,
    paddingBottom: 40,
    gap: 18,
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelGhost: {
    paddingVertical: 8,
  },
  cameraHeader: {
    paddingTop: 62,
    paddingHorizontal: 20,
    paddingBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cameraCancelButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: 999,
    height: 36,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraPreview: {
    flex: 1,
    backgroundColor: '#1A1A18',
  },
  viewfinderBorder: {
    position: 'absolute',
    top: 22,
    left: 22,
    right: 22,
    bottom: 22,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.7)',
    borderRadius: 14,
  },
  cameraPendingText: {
    fontFamily: AppFonts.mono400,
    fontSize: 12,
    color: '#BBBBBB',
    textAlign: 'center',
    paddingHorizontal: 24,
  },
  cameraDenied: {
    width: '100%',
    alignItems: 'center',
    paddingHorizontal: 26,
    gap: 14,
  },
  cameraDeniedTitle: {
    fontFamily: AppFonts.display600,
    fontSize: 18,
    color: '#FFFFFF',
    textAlign: 'center',
  },
  cameraDeniedText: {
    fontFamily: AppFonts.sans400,
    fontSize: 13.5,
    lineHeight: 19,
    color: '#BBBBBB',
    textAlign: 'center',
  },
  viewfinder: {
    flex: 1,
    marginHorizontal: 28,
    marginVertical: 10,
    borderRadius: 18,
    backgroundColor: '#2A2824',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  shutterRow: {
    paddingVertical: 22,
    paddingBottom: 48,
    alignItems: 'center',
  },
  shutter: {
    width: 76,
    height: 76,
    borderRadius: 999,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    padding: 4,
  },
  shutterInner: {
    width: '100%',
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
  },
  galleryPadding: {
    paddingTop: 62,
    paddingHorizontal: 20,
    paddingBottom: 40,
    gap: 16,
  },
  galleryTile: {
    width: '32.2%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formChip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
