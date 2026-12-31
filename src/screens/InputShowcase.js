import React, { useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import ChoiceChips from '../components/form/ChoiceChips';
import CatalogSelect from '../components/form/CatalogSelect';
import FormActions from '../components/form/FormActions';
import FormField from '../components/form/FormField';
import FormSection from '../components/form/FormSection';
import SearchField from '../components/form/SearchField';
import TextField from '../components/form/TextField';
import { colors, fonts, radius, spacing } from '../theme/tokens';
import { parseAmount } from '../utils/inputFormat';

const INITIAL_CATEGORIES = [
  { _id: 'cat-1', descripcion: 'Bebidas' },
  { _id: 'cat-2', descripcion: 'Lácteos' },
  { _id: 'cat-3', descripcion: 'Almacén' },
  { _id: 'cat-4', descripcion: 'Snacks y golosinas' },
  { _id: 'cat-5', descripcion: 'Limpieza' },
];

const INITIAL_BRANDS = [
  { _id: 'brand-1', descripcion: 'Coca-Cola' },
  { _id: 'brand-2', descripcion: 'Arcor' },
  { _id: 'brand-3', descripcion: 'Marca propia' },
];

const INITIAL_PROVIDERS = [
  { _id: 'prov-1', descripcion: 'Distribuidora Norte' },
  { _id: 'prov-2', descripcion: 'Mayorista del Litoral' },
];

const SIMULATION_OPTIONS = [
  { value: 'normal', label: 'Normal' },
  { value: 'slow', label: 'Lento' },
  { value: 'error', label: 'Error de red' },
  { value: 'empty', label: 'Vacío' },
];

const SIMULATION_HINTS = {
  normal: 'Datos de ejemplo con una demora breve.',
  slow: 'Demora de 1,6 s para ver el estado de carga.',
  error: 'La carga falla para probar el mensaje de error y el reintento.',
  empty: 'El catálogo no tiene opciones: se muestra el estado vacío.',
};

const ROLE_OPTIONS = [
  { value: 'admin', label: 'Administrador' },
  { value: 'vendedor', label: 'Vendedor' },
  { value: 'deposito', label: 'Depósito' },
];

const DAY_OPTIONS = [
  { value: 'lun', label: 'Lun' },
  { value: 'mar', label: 'Mar' },
  { value: 'mie', label: 'Mié' },
  { value: 'jue', label: 'Jue' },
  { value: 'vie', label: 'Vie' },
  { value: 'sab', label: 'Sáb' },
];

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * In-memory catalog adapter for the preview. Mirrors the real client contract
 * (list / create / rename) and the 409 duplicate shape used by duplicateAlert.
 */
function createMockCatalogClient(initialItems, simulationRef, entityCode) {
  let items = initialItems.map((item) => ({ ...item }));
  let nextId = 1;

  const duplicateError = (descripcion) => ({
    response: {
      status: 409,
      data: {
        error: `DUPLICATE_${entityCode}`,
        matchType: 'exact',
        existing: { descripcion },
      },
    },
  });

  const networkError = () => ({
    response: {
      status: 503,
      data: { message: 'Sin conexión con el servidor. Revisá tu conexión e intentá de nuevo.' },
    },
  });

  const simulateRequest = async () => {
    const mode = simulationRef.current;
    await wait(mode === 'slow' ? 1600 : 450);
    if (mode === 'error') throw networkError();
    return mode;
  };

  return {
    async list() {
      const mode = await simulateRequest();
      // In "empty" mode the catalog starts empty, but items created during the
      // preview stay visible so the create flow can be tested end to end.
      if (mode === 'empty') {
        return items
          .filter((item) => String(item._id).startsWith('local-'))
          .map((item) => ({ ...item }));
      }
      return items.map((item) => ({ ...item }));
    },
    async create(descripcion, allowDuplicate = false) {
      await simulateRequest();
      const existing = items.find(
        (item) => item.descripcion.toLowerCase() === descripcion.toLowerCase()
      );
      if (existing && !allowDuplicate) throw duplicateError(existing.descripcion);
      const created = { _id: `local-${entityCode}-${nextId++}`, descripcion };
      items = [...items, created];
      return { ...created };
    },
    async rename(id, descripcion, allowDuplicate = false) {
      await simulateRequest();
      const existing = items.find(
        (item) =>
          String(item._id) !== String(id) &&
          item.descripcion.toLowerCase() === descripcion.toLowerCase()
      );
      if (existing && !allowDuplicate) throw duplicateError(existing.descripcion);
      const target = items.find((item) => String(item._id) === String(id));
      if (!target) {
        throw {
          response: { status: 404, data: { message: 'La opción ya no existe. Cerrá y volvé a abrir la lista.' } },
        };
      }
      const updated = { ...target, descripcion };
      items = items.map((item) => (String(item._id) === String(id) ? updated : item));
      return { ...updated };
    },
  };
}

export default function InputShowcase({ navigation }) {
  const simulationRef = useRef('normal');
  const [simulation, setSimulation] = useState('normal');

  const catalogClients = useMemo(
    () => ({
      categorie: createMockCatalogClient(INITIAL_CATEGORIES, simulationRef, 'CATEGORIE'),
      brand: createMockCatalogClient(INITIAL_BRANDS, simulationRef, 'BRAND'),
      provider: createMockCatalogClient(INITIAL_PROVIDERS, simulationRef, 'PROVIDER'),
    }),
    []
  );

  const [descripcion, setDescripcion] = useState('');
  const [stock, setStock] = useState('');
  const [precioUnitario, setPrecioUnitario] = useState('');
  const [precioCompra, setPrecioCompra] = useState('');
  const [codigoBarras, setCodigoBarras] = useState('');
  const [password, setPassword] = useState('');
  const [notas, setNotas] = useState('');
  const [stockMinimo, setStockMinimo] = useState('');
  const [search, setSearch] = useState('');

  const [categoriaId, setCategoriaId] = useState('cat-1');
  const [categoriaLabel, setCategoriaLabel] = useState('Bebidas');
  const [marcaId, setMarcaId] = useState('');
  const [marcaLabel, setMarcaLabel] = useState('');
  const [proveedorId, setProveedorId] = useState('');
  const [proveedorLabel, setProveedorLabel] = useState('');
  const [filtroCategoriaId, setFiltroCategoriaId] = useState('');
  const [filtroCategoriaLabel, setFiltroCategoriaLabel] = useState('');

  const [rol, setRol] = useState('vendedor');
  const [dias, setDias] = useState(['lun', 'jue']);

  const [errors, setErrors] = useState({});
  const [savedMessage, setSavedMessage] = useState('');

  const clearError = (key) => {
    if (!errors[key]) return;
    setErrors((previous) => {
      const next = { ...previous };
      delete next[key];
      return next;
    });
  };

  const changeSimulation = (next) => {
    simulationRef.current = next;
    setSimulation(next);
  };

  const handleSubmit = () => {
    const nextErrors = {};
    if (descripcion.trim() === '') {
      nextErrors.descripcion = 'Ingresá la descripción del producto.';
    }
    if (precioUnitario.trim() === '' || parseAmount(precioUnitario) <= 0) {
      nextErrors.precioUnitario = 'El precio tiene que ser mayor a 0.';
    }
    if (!categoriaId) {
      nextErrors.categoria = 'Elegí una categoría.';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setSavedMessage('');
      return;
    }
    setSavedMessage('Formulario válido. No se envían datos: esta es una vista previa local.');
  };

  const handleReset = () => {
    setDescripcion('');
    setStock('');
    setPrecioUnitario('');
    setPrecioCompra('');
    setCodigoBarras('');
    setPassword('');
    setNotas('');
    setStockMinimo('');
    setSearch('');
    setCategoriaId('cat-1');
    setCategoriaLabel('Bebidas');
    setMarcaId('');
    setMarcaLabel('');
    setProveedorId('');
    setProveedorLabel('');
    setFiltroCategoriaId('');
    setFiltroCategoriaLabel('');
    setRol('vendedor');
    setDias(['lun', 'jue']);
    setErrors({});
    setSavedMessage('');
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel="Volver"
          >
            <Feather name="arrow-left" size={18} color={colors.onPrimary} />
          </TouchableOpacity>
          <View style={styles.headerText}>
            <Text style={styles.headerTitle}>Vista previa de inputs</Text>
            <Text style={styles.headerSubtitle}>Propuesta de estilo y comportamiento · datos simulados</Text>
          </View>
        </View>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
        >
          <FormSection
            title="Simulación del catálogo"
            subtitle="Define cómo responde el selector al abrirse."
          >
            <ChoiceChips
              options={SIMULATION_OPTIONS}
              value={simulation}
              onChange={changeSimulation}
            />
            <Text style={styles.simulationHint}>{SIMULATION_HINTS[simulation]}</Text>
          </FormSection>

          <FormSection title="Información básica">
            <TextField
              label="Descripción del producto"
              required
              value={descripcion}
              onChangeText={(text) => {
                setDescripcion(text);
                clearError('descripcion');
              }}
              placeholder="Ej: Coca Cola 350 ml"
              error={errors.descripcion}
              helper="Nombre visible en el catálogo."
              returnKeyType="next"
            />
            <TextField
              label="Stock inicial"
              required
              variant="numeric"
              value={stock}
              onChangeText={setStock}
              placeholder="0"
            />
            <TextField
              label="Precio unitario"
              required
              variant="currency"
              value={precioUnitario}
              onChangeText={(text) => {
                setPrecioUnitario(text);
                clearError('precioUnitario');
              }}
              placeholder="0.00"
              error={errors.precioUnitario}
              helper="Acepta coma o punto; se normaliza a punto."
            />
            <TextField
              label="Precio de compra"
              variant="currency"
              value={precioCompra}
              onChangeText={setPrecioCompra}
              placeholder="0.00"
              helper="Opcional. Se usa para calcular la ganancia."
            />
            <TextField
              label="Código de barras"
              value={codigoBarras}
              onChangeText={setCodigoBarras}
              placeholder="Ej: 1234567890"
            />
          </FormSection>

          <FormSection
            title="Categorización"
            subtitle="Creá o renombrá opciones sin salir del formulario."
          >
            <CatalogSelect
              name="Categoría"
              path="categorie"
              client={catalogClients.categorie}
              realtime={false}
              creatable
              renamable
              required
              value={categoriaId}
              label={categoriaLabel}
              onChange={(id, item) => {
                setCategoriaId(id);
                setCategoriaLabel(item?.descripcion || '');
                clearError('categoria');
              }}
              error={errors.categoria}
            />
            <CatalogSelect
              name="Marca"
              path="brand"
              client={catalogClients.brand}
              realtime={false}
              creatable
              renamable
              value={marcaId}
              label={marcaLabel}
              onChange={(id, item) => {
                setMarcaId(id);
                setMarcaLabel(item?.descripcion || '');
              }}
            />
            <CatalogSelect
              name="Proveedor"
              path="provider"
              client={catalogClients.provider}
              realtime={false}
              creatable
              renamable
              value={proveedorId}
              label={proveedorLabel}
              onChange={(id, item) => {
                setProveedorId(id);
                setProveedorLabel(item?.descripcion || '');
              }}
              helper="Escribí en la búsqueda para crear uno nuevo."
            />
            <View style={styles.valuePreview}>
              <Text style={styles.valuePreviewText}>
                Categoría seleccionada · id: {categoriaId || '—'} · etiqueta: {categoriaLabel || '—'}
              </Text>
            </View>
          </FormSection>

          <FormSection
            title="Selector simple"
            subtitle="Sin crear ni renombrar, como en «Actualizar precios»."
          >
            <CatalogSelect
              name="Categoría"
              path="categorie"
              client={catalogClients.categorie}
              realtime={false}
              value={filtroCategoriaId}
              label={filtroCategoriaLabel}
              onChange={(id, item) => {
                setFiltroCategoriaId(id);
                setFiltroCategoriaLabel(item?.descripcion || '');
              }}
              placeholder="Elegí una categoría para filtrar"
            />
          </FormSection>

          <FormSection
            title="Estados de campo"
            subtitle="Foco, error, deshabilitado, contraseña, multilínea y búsqueda."
          >
            <TextField
              label="Contraseña"
              variant="password"
              value={password}
              onChangeText={setPassword}
              placeholder="Ingresá la contraseña"
              helper="Mínimo 6 caracteres."
            />
            <TextField
              label="Stock mínimo"
              variant="numeric"
              value={stockMinimo}
              onChangeText={setStockMinimo}
              placeholder="0"
              error="Tiene que ser mayor a 0."
            />
            <TextField
              label="Código interno"
              value="AUTO-001"
              disabled
              helper="Generado por el sistema; no se edita."
            />
            <TextField
              label="Notas"
              variant="multiline"
              value={notas}
              onChangeText={setNotas}
              placeholder="Ej: Se vende por caja cerrada."
            />
            <FormField label="Búsqueda">
              <SearchField
                value={search}
                onChangeText={setSearch}
                placeholder="Buscar producto…"
              />
            </FormField>
          </FormSection>

          <FormSection title="Opciones" subtitle="Chips de selección única y múltiple.">
            <FormField label="Rol" required>
              <ChoiceChips options={ROLE_OPTIONS} value={rol} onChange={setRol} />
            </FormField>
            <FormField label="Días de envío">
              <ChoiceChips multiple options={DAY_OPTIONS} value={dias} onChange={setDias} />
            </FormField>
          </FormSection>

          {savedMessage !== '' ? (
            <View style={styles.savedBanner} accessibilityLiveRegion="polite">
              <Feather name="check-circle" size={18} color={colors.success} />
              <Text style={styles.savedText}>{savedMessage}</Text>
            </View>
          ) : null}

          <FormActions
            onCancel={handleReset}
            cancelLabel="Restablecer"
            onSubmit={handleSubmit}
            submitLabel="Probar guardado"
            submitIcon="check"
            style={styles.actions}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  flex: {
    flex: 1,
  },
  header: {
    backgroundColor: colors.primary,
    paddingTop: 50,
    paddingBottom: 18,
    paddingHorizontal: 15,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  backButton: {
    padding: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: 10,
    marginRight: 10,
  },
  headerText: {
    flex: 1,
  },
  headerTitle: {
    color: colors.onPrimary,
    fontSize: 20,
    fontFamily: fonts.bold,
  },
  headerSubtitle: {
    color: '#DBEAFE',
    fontSize: 13,
    fontFamily: fonts.regular,
    marginTop: 2,
  },
  body: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl + spacing.sm,
  },
  simulationHint: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.inkMuted,
    marginTop: spacing.md,
  },
  valuePreview: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.sm,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    marginTop: -spacing.xs,
  },
  valuePreviewText: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.inkSecondary,
  },
  savedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.successSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  savedText: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.success,
  },
  actions: {
    marginBottom: spacing.xxl,
  },
});
