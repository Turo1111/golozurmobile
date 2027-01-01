import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import FormField from './FormField';
import SearchField from './SearchField';
import FormActions from './FormActions';
import TextField from './TextField';
import useCatalogOptions from '../../hooks/useCatalogOptions';
import { colors, control, fonts, radius, spacing } from '../../theme/tokens';
import { normalizeSearchText } from '../../utils/inputFormat';
import { confirmDuplicate, getApiErrorMessage, isDuplicateResponse } from '../../utils/duplicateAlert';

const sameId = (a, b) => String(a ?? '') === String(b ?? '');

/**
 * Catalog selector (replaces InputSelect / InputSelectAdd).
 *
 * Props:
 * - value: selected id ('' when empty)
 * - label: visible description for the selected id (keeps edit mode consistent)
 * - onChange(id, item | null)
 * - name: field name used for labels and copy (e.g. "Categoría")
 * - path: catalog endpoint (e.g. "categorie")
 * - creatable / renamable: enable inline create / rename inside the sheet
 * - client: optional catalog adapter (preview/tests); defaults to the shared API
 * - realtime: subscribe to catalog socket events (default true)
 */
export default function CatalogSelect({
  value = '',
  label = '',
  onChange,
  name = 'Opción',
  path,
  creatable = false,
  renamable = false,
  placeholder,
  required = false,
  helper,
  error,
  disabled = false,
  client,
  realtime = true,
}) {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [overlayHeight, setOverlayHeight] = useState(0);
  const keyboardOpenRef = useRef(false);
  const closedHeightRef = useRef(0);

  // The Modal window on Android is not resized by the keyboard in practice, so the
  // sheet lifts itself using the reported keyboard height. If a platform does
  // resize the window (overlay height shrinks), the already-resized portion is
  // subtracted so the sheet is never lifted twice.
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (event) => {
      keyboardOpenRef.current = true;
      setKeyboardHeight(Math.max(0, Math.round(event?.endCoordinates?.height ?? 0)));
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      keyboardOpenRef.current = false;
      setKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const handleOverlayLayout = (event) => {
    const height = event?.nativeEvent?.layout?.height ?? 0;
    if (height <= 0) return;
    if (!keyboardOpenRef.current) closedHeightRef.current = height;
    setOverlayHeight((previous) => (Math.abs(previous - height) > 0.5 ? height : previous));
  };

  const {
    data,
    loading,
    error: loadError,
    load,
    upsert,
    client: catalogClient,
  } = useCatalogOptions({ path, client, realtime });

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState('list'); // 'list' | 'create' | 'rename'
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const savingRef = useRef(false);

  const itemList = Array.isArray(data) ? data : [];
  const selectedItem = useMemo(
    () => itemList.find((item) => sameId(item._id, value)) || null,
    [itemList, value]
  );
  const displayLabel = label || selectedItem?.descripcion || '';
  const normalizedQuery = normalizeSearchText(query);
  const filtered = useMemo(() => {
    if (!normalizedQuery) return itemList;
    return itemList.filter((item) =>
      normalizeSearchText(item?.descripcion || '').includes(normalizedQuery)
    );
  }, [itemList, normalizedQuery]);
  const exactMatch =
    normalizedQuery !== '' &&
    itemList.some((item) => normalizeSearchText(item?.descripcion || '') === normalizedQuery);
  const canCreate = creatable && normalizedQuery !== '' && !exactMatch;
  const hasError = typeof error === 'string' && error.trim() !== '';

  // Layout budget: overlay height (measured in the Modal window) minus whatever the
  // keyboard still covers after accounting for a possible window resize.
  const baseOverlayHeight = overlayHeight > 0 ? overlayHeight : windowHeight;
  const closedHeight = closedHeightRef.current || baseOverlayHeight;
  const resizeShrink = Math.max(0, closedHeight - baseOverlayHeight);
  const keyboardLift = Math.max(0, keyboardHeight - resizeShrink);
  const availableHeight = Math.max(240, baseOverlayHeight - keyboardLift);
  const sheetMaxHeight = Math.max(220, availableHeight - spacing.xxl);
  const bottomInset = Math.max(insets.bottom, spacing.lg);
  const showSelectedBar = renamable && value !== '' && displayLabel !== '';
  const listChromeHeight =
    12 + 60 + 60 + bottomInset + (creatable ? 60 : 0) + (showSelectedBar ? 64 : 0);
  const listMaxHeight = Math.max(120, sheetMaxHeight - listChromeHeight);
  const formMaxHeight = Math.max(160, sheetMaxHeight - (12 + 60 + bottomInset));

  const sheetTitle =
    mode === 'create'
      ? `Crear ${name.toLowerCase()}`
      : mode === 'rename'
        ? `Renombrar ${name.toLowerCase()}`
        : `Elegir ${name.toLowerCase()}`;

  const openSheet = () => {
    if (disabled) return;
    // A keyboard left open from another field must not cover the sheet.
    Keyboard.dismiss();
    setQuery('');
    setMode('list');
    setDraft('');
    setSaveError('');
    setOpen(true);
    load();
  };

  const closeSheet = () => {
    Keyboard.dismiss();
    setOpen(false);
  };

  const selectItem = (item) => {
    if (onChange) onChange(item._id, item);
    Keyboard.dismiss();
    setOpen(false);
  };

  const clearValue = () => {
    if (disabled) return;
    if (onChange) onChange('', null);
  };

  const startCreate = (initialText = '') => {
    setDraft(initialText);
    setSaveError('');
    setMode('create');
  };

  const startRename = () => {
    const current = selectedItem?.descripcion || displayLabel;
    if (!current) return;
    setDraft(current);
    setSaveError('');
    setMode('rename');
  };

  const handleCreate = async (allowDuplicate = false) => {
    const descripcion = draft.trim();
    if (descripcion === '' || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setSaveError('');
    try {
      const created = await catalogClient.create(descripcion, allowDuplicate);
      const createdItem = {
        ...(created && typeof created === 'object' ? created : {}),
        _id: created?._id ?? `local-${Date.now()}`,
        descripcion: created?.descripcion || descripcion,
      };
      upsert(createdItem);
      savingRef.current = false;
      setSaving(false);
      setMode('list');
      setQuery('');
      setOpen(false);
      Keyboard.dismiss();
      if (onChange) onChange(createdItem._id, createdItem);
    } catch (e) {
      savingRef.current = false;
      setSaving(false);
      if (isDuplicateResponse(e)) {
        confirmDuplicate({ error: e, onConfirm: () => handleCreate(true) });
        return;
      }
      setSaveError(getApiErrorMessage(e, 'No se pudo crear. Intentá de nuevo.'));
    }
  };

  const handleRename = async (allowDuplicate = false) => {
    const descripcion = draft.trim();
    const id = selectedItem?._id ?? value;
    if (descripcion === '' || !id || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setSaveError('');
    try {
      const updated = await catalogClient.rename(id, descripcion, allowDuplicate);
      const updatedItem = {
        ...(selectedItem || {}),
        ...(updated && typeof updated === 'object' ? updated : {}),
        _id: updated?._id ?? id,
        descripcion: updated?.descripcion || descripcion,
      };
      upsert(updatedItem);
      savingRef.current = false;
      setSaving(false);
      setMode('list');
      setQuery('');
      setOpen(false);
      Keyboard.dismiss();
      // Keep the selection: the parent updates the visible label to the new name.
      if (onChange) onChange(updatedItem._id, updatedItem);
    } catch (e) {
      savingRef.current = false;
      setSaving(false);
      if (isDuplicateResponse(e)) {
        confirmDuplicate({ error: e, onConfirm: () => handleRename(true) });
        return;
      }
      setSaveError(getApiErrorMessage(e, 'No se pudo renombrar. Intentá de nuevo.'));
    }
  };

  const renderList = () => {
    const showEmpty = !loading && !loadError && filtered.length === 0;

    return (
      <>
        <SearchField
          value={query}
          onChangeText={setQuery}
          placeholder={`Buscar ${name.toLowerCase()}…`}
          accessibilityLabel={`Buscar ${name.toLowerCase()}`}
          style={styles.searchField}
        />

        {creatable ? (
          <Pressable
            onPress={() => startCreate('')}
            style={({ pressed }) => [styles.addButton, pressed && styles.rowPressed]}
            accessibilityRole="button"
            accessibilityLabel={`Agregar ${name.toLowerCase()}`}
          >
            <Feather name="plus-circle" size={18} color={colors.primary} />
            <Text style={styles.addButtonText}>Agregar {name.toLowerCase()}</Text>
          </Pressable>
        ) : null}

        {showSelectedBar ? (
          <View style={styles.selectedBar}>
            <View style={styles.selectedInfo}>
              <Text style={styles.selectedEyebrow}>Seleccionado</Text>
              <Text style={styles.selectedValue} numberOfLines={1}>
                {selectedItem?.descripcion || displayLabel}
              </Text>
            </View>
            <Pressable
              onPress={startRename}
              style={styles.renameButton}
              accessibilityRole="button"
              accessibilityLabel={`Renombrar ${selectedItem?.descripcion || displayLabel}`}
            >
              <Feather name="edit-2" size={15} color={colors.primary} />
              <Text style={styles.renameText}>Renombrar</Text>
            </Pressable>
          </View>
        ) : null}

        {loading && itemList.length === 0 ? (
          <View style={styles.stateBox}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.stateText}>Cargando opciones…</Text>
          </View>
        ) : (
          <>
            {loadError ? (
              <View style={styles.errorBox} accessibilityLiveRegion="polite">
                <Feather name="alert-circle" size={18} color={colors.danger} />
                <View style={styles.errorInfo}>
                  <Text style={styles.errorTitle}>No pudimos cargar las opciones.</Text>
                  <Text style={styles.errorDetail}>{loadError}</Text>
                </View>
                <Pressable
                  onPress={() => load()}
                  style={styles.retryButton}
                  accessibilityRole="button"
                  accessibilityLabel="Reintentar carga de opciones"
                >
                  <Text style={styles.retryText}>Reintentar</Text>
                </Pressable>
              </View>
            ) : null}

            {itemList.length > 0 || canCreate || !loadError ? (
              <ScrollView
                style={{ maxHeight: listMaxHeight }}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.listContent}
                showsVerticalScrollIndicator={false}
              >
                {loading && itemList.length > 0 ? (
                  <View style={styles.updatingRow}>
                    <ActivityIndicator size="small" color={colors.primary} />
                    <Text style={styles.stateText}>Actualizando opciones…</Text>
                  </View>
                ) : null}

                {canCreate ? (
                  <Pressable
                    onPress={() => startCreate(query.trim())}
                    style={({ pressed }) => [styles.createRow, pressed && styles.rowPressed]}
                    accessibilityRole="button"
                    accessibilityLabel={`Crear ${query.trim()}`}
                  >
                    <Feather name="plus-circle" size={18} color={colors.primary} />
                    <Text style={styles.createText} numberOfLines={1}>
                      Crear «{query.trim()}»
                    </Text>
                  </Pressable>
                ) : null}

                {filtered.map((item) => {
                  const selected = sameId(item._id, value);
                  return (
                    <Pressable
                      key={String(item._id)}
                      onPress={() => selectItem(item)}
                      style={({ pressed }) => [
                        styles.row,
                        selected && styles.rowSelected,
                        pressed && styles.rowPressed,
                      ]}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      accessibilityLabel={`${item.descripcion}${selected ? ', seleccionado' : ''}`}
                    >
                      <Text
                        style={[styles.rowText, selected && styles.rowTextSelected]}
                        numberOfLines={2}
                      >
                        {item.descripcion}
                      </Text>
                      {selected ? (
                        <Feather name="check" size={18} color={colors.primary} />
                      ) : null}
                    </Pressable>
                  );
                })}

                {showEmpty ? (
                  <View style={styles.stateBox}>
                    <Feather name="inbox" size={28} color={colors.inkMuted} />
                    <Text style={styles.stateText}>
                      {normalizedQuery !== ''
                        ? `No hay resultados para «${query.trim()}».`
                        : 'Todavía no hay opciones cargadas.'}
                    </Text>
                    {creatable ? (
                      <Text style={styles.stateHint}>
                        Escribí un nombre en la búsqueda para crear la primera.
                      </Text>
                    ) : null}
                  </View>
                ) : null}
              </ScrollView>
            ) : null}
          </>
        )}
      </>
    );
  };

  const renderForm = () => {
    const isRename = mode === 'rename';
    const submit = () => (isRename ? handleRename() : handleCreate());
    return (
      <ScrollView
        style={{ maxHeight: formMaxHeight }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <TextField
          label={isRename ? 'Nuevo nombre' : 'Nombre'}
          required
          value={draft}
          onChangeText={(text) => {
            setDraft(text);
            if (saveError) setSaveError('');
          }}
          placeholder={isRename ? 'Escribí el nuevo nombre' : 'Escribí el nombre'}
          autoFocus
          editable={!saving}
          error={saveError}
          helper={
            isRename
              ? 'El nuevo nombre se usará en todos los productos que tengan este campo seleccionado.'
              : undefined
          }
          returnKeyType="done"
          onSubmitEditing={submit}
        />
        <FormActions
          onCancel={() => {
            if (saving) return;
            setMode('list');
            setSaveError('');
          }}
          cancelLabel="Cancelar"
          onSubmit={submit}
          submitLabel={isRename ? 'Guardar nombre' : 'Crear'}
          savingLabel={isRename ? 'Guardando…' : 'Creando…'}
          submitIcon={isRename ? 'check' : 'plus'}
          saving={saving}
          disabled={draft.trim() === ''}
          style={styles.sheetActions}
        />
      </ScrollView>
    );
  };

  return (
    <>
      <View style={styles.wrapper}>
        <FormField label={name} required={required} helper={helper} error={error}>
          <View
            style={[
              styles.triggerBox,
              open && styles.triggerBoxActive,
              hasError && styles.triggerBoxError,
              disabled && styles.triggerBoxDisabled,
            ]}
          >
            <Pressable
              style={styles.triggerMain}
              onPress={openSheet}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityLabel={`${name}: ${displayLabel || 'sin selección'}`}
              accessibilityHint="Abre la lista de opciones"
              accessibilityState={{ expanded: open, disabled: Boolean(disabled) }}
            >
              <Text
                style={[
                  styles.triggerText,
                  displayLabel === '' && styles.triggerPlaceholder,
                  disabled && styles.triggerTextDisabled,
                ]}
                numberOfLines={1}
              >
                {displayLabel || placeholder || `Elegí ${name.toLowerCase()}`}
              </Text>
              <Feather name="chevron-down" size={20} color={colors.inkMuted} />
            </Pressable>

            {displayLabel !== '' && !disabled ? (
              <Pressable
                onPress={clearValue}
                style={styles.clearButton}
                hitSlop={control.hitSlop}
                accessibilityRole="button"
                accessibilityLabel={`Quitar ${name.toLowerCase()}`}
              >
                <Feather name="x-circle" size={19} color={colors.inkMuted} />
              </Pressable>
            ) : null}
          </View>
        </FormField>
      </View>

      <Modal
        visible={open}
        transparent
        animationType="slide"
        onRequestClose={closeSheet}
        statusBarTranslucent
      >
        <View style={styles.overlay} onLayout={handleOverlayLayout}>
          <Pressable
            style={styles.backdrop}
            onPress={closeSheet}
            accessibilityRole="button"
            accessibilityLabel="Cerrar selector"
          />
          <View
            style={[styles.avoider, { paddingBottom: keyboardLift }]}
            pointerEvents="box-none"
          >
            <View
              style={[
                styles.sheet,
                {
                  paddingBottom: bottomInset,
                  maxHeight: sheetMaxHeight,
                },
              ]}
            >
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle} accessibilityRole="header">
                  {sheetTitle}
                </Text>
                <Pressable
                  onPress={closeSheet}
                  style={styles.closeButton}
                  hitSlop={4}
                  accessibilityRole="button"
                  accessibilityLabel="Cerrar"
                >
                  <Feather name="x" size={20} color={colors.inkSecondary} />
                </Pressable>
              </View>

              {mode === 'list' ? renderList() : renderForm()}
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: spacing.lg,
  },
  triggerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: control.inputHeight,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  triggerBoxActive: {
    borderWidth: 2,
    borderColor: colors.primary,
  },
  triggerBoxError: {
    borderWidth: 2,
    borderColor: colors.danger,
  },
  triggerBoxDisabled: {
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.borderSoft,
  },
  triggerMain: {
    flex: 1,
    minHeight: control.inputHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 14,
    paddingRight: spacing.sm,
    gap: spacing.sm,
  },
  triggerText: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 16,
    color: colors.ink,
  },
  triggerPlaceholder: {
    color: colors.inkMuted,
  },
  triggerTextDisabled: {
    color: colors.inkMuted,
  },
  clearButton: {
    width: control.minHeight,
    minHeight: control.inputHeight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.scrim,
  },
  avoider: {
    flex: 1,
    width: '100%',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  sheetTitle: {
    flex: 1,
    fontFamily: fonts.bold,
    fontSize: 17,
    color: colors.inkSecondary,
  },
  closeButton: {
    width: control.minHeight,
    height: control.minHeight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -spacing.sm,
  },
  searchField: {
    marginBottom: spacing.md,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: control.minHeight,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    marginBottom: spacing.md,
  },
  addButtonText: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.primary,
  },
  selectedBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    paddingLeft: spacing.md,
    paddingRight: spacing.sm,
    marginBottom: spacing.md,
  },
  selectedInfo: {
    flex: 1,
    paddingVertical: spacing.sm,
    marginRight: spacing.sm,
  },
  selectedEyebrow: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.inkMuted,
  },
  selectedValue: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.ink,
  },
  renameButton: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: control.minHeight,
    paddingHorizontal: spacing.md,
    gap: spacing.xs + 2,
  },
  renameText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.primary,
  },
  stateBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xxl,
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  stateText: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.inkMuted,
    textAlign: 'center',
  },
  stateHint: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.inkMuted,
    textAlign: 'center',
  },
  updatingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  errorInfo: {
    flex: 1,
  },
  errorTitle: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.danger,
  },
  errorDetail: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.danger,
    marginTop: 2,
  },
  retryButton: {
    minHeight: control.minHeight,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.danger,
  },
  retryText: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.danger,
  },
  listContent: {
    paddingBottom: spacing.xs,
  },
  createRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingHorizontal: spacing.xs,
    gap: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSoft,
  },
  createText: {
    flex: 1,
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.primary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
    paddingHorizontal: spacing.xs,
    gap: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSoft,
  },
  rowSelected: {
    backgroundColor: colors.primarySoft,
  },
  rowPressed: {
    opacity: 0.7,
  },
  rowText: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 16,
    color: colors.ink,
    paddingVertical: spacing.sm,
  },
  rowTextSelected: {
    fontFamily: fonts.bold,
    color: colors.primary,
  },
  sheetActions: {
    marginTop: spacing.xs,
  },
});
