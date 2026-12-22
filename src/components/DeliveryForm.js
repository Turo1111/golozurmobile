import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation } from '@react-navigation/native';
import apiClient from '../utils/client';
import useInternetStatus from '../hooks/useInternetStatus';
import useThermalPrintWorkflow from '../hooks/useThermalPrintWorkflow';

// CCA-MOB-01: record delivery and collection, then print.
//
// The strict boundary from the ticket: save and acknowledge first, print second. A print
// failure never resubmits the operation, and a retry after an unknown acknowledgement reuses
// the same operationId so the server resolves it as a replay instead of a second collection.
//
// Shared by the full-screen RegisterDelivery screen and by the post-sale modal, so both
// paths apply the exact same rules. `onClose` is whatever "done" means for the host: go back
// to the previous screen, or close the modal.

const OUTCOME_TOTAL = 'total';
const OUTCOME_PARTIAL = 'partial';
const OUTCOME_NONE = 'none';

const METHODS = ['Efectivo', 'Transferencia', 'Efectivo + transferencia'];

const COLOR = {
  primary: '#3b5998',
  accent: '#6e8c47',
  text: '#1f2933',
  muted: '#6b7280',
  border: '#e4e7eb',
  danger: '#b42318',
  success: '#067647',
  card: '#ffffff',
  background: '#f5f7fa'
};

const buildOperationId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

const toCents = (value) => Math.round(Number(value) * 100);

const money = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? `$${number.toFixed(2)}` : '$0.00';
};

const errorCopy = (code) => {
  switch (code) {
    case 'PAGO_EXCEDE_DEUDA':
      return 'El importe supera la deuda total del cliente. Revisá el monto antes de continuar.';
    case 'VENTA_SIN_CLIENTE':
      return 'La venta no tiene un cliente vinculado. Asigná el cliente antes de continuar.';
    case 'PORCENTAJE_NO_SOPORTADO':
    case 'TOTAL_INCONSISTENTE':
      return 'No se pudo validar el importe de la venta. Revisá la venta antes de continuar.';
    case 'OPERATION_ID_REQUERIDO':
      return 'La operación no tiene identificador. Volvé a abrir el formulario.';
    default:
      return 'No se pudo guardar la entrega y el pago. Conservamos los datos para reintentar.';
  }
};

export default function DeliveryForm({ saleId, onClose }) {
  const navigation = useNavigation();

  const [sale, setSale] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const [outcome, setOutcome] = useState(OUTCOME_TOTAL);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState(METHODS[0]);
  const [cash, setCash] = useState('');
  const [transfer, setTransfer] = useState('');

  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [unknownOutcome, setUnknownOutcome] = useState(false);

  const isConnected = useInternetStatus();
  const workflow = useThermalPrintWorkflow(navigation);

  // One identity per delivery attempt, kept across retries. Reusing it is what makes a retry
  // safe: the server answers with the original result instead of a second collection.
  const operationIdRef = useRef(buildOperationId());
  // State alone cannot stop two taps in the same tick: the guard has to be synchronous.
  const savingRef = useRef(false);

  const clientId = sale?.idCliente ? String(sale.idCliente) : null;

  const loadSale = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const response = await apiClient.get(`/sale/${saleId}`);
      setSale(response.data?.r ?? null);
    } catch (error) {
      console.error('[DeliveryForm] load', error);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [saleId]);

  useEffect(() => {
    loadSale();
  }, [loadSale]);

  const amountDue = sale ? Number(sale.total) : 0;

  const collected = useMemo(() => {
    if (outcome === OUTCOME_TOTAL) return amountDue;
    if (outcome === OUTCOME_NONE) return 0;
    const parsed = parseFloat(amount);
    return Number.isFinite(parsed) ? parsed : 0;
  }, [outcome, amount, amountDue]);

  const remaining = useMemo(() => Math.max(0, amountDue - collected), [amountDue, collected]);

  const validate = () => {
    const errors = {};

    if (outcome === OUTCOME_PARTIAL) {
      const parsed = parseFloat(amount);
      if (!Number.isFinite(parsed) || toCents(parsed) <= 0) {
        errors.amount = 'Ingresá un importe mayor que $0.';
      }
    }

    if (method === 'Efectivo + transferencia') {
      const cashValue = cash.trim();
      const transferValue = transfer.trim();
      if ((cashValue === '') !== (transferValue === '')) {
        errors.split = 'Completá ambos importes para registrar el desglose.';
      } else if (cashValue !== '' && transferValue !== '') {
        const cashCents = toCents(cashValue);
        const transferCents = toCents(transferValue);
        if (!Number.isFinite(cashCents) || !Number.isFinite(transferCents) ||
            cashCents + transferCents !== toCents(collected)) {
          errors.split = 'Los importes en efectivo y transferencia deben sumar el total cobrado.';
        }
      }
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const submit = async () => {
    if (savingRef.current) return;

    if (!isConnected) {
      setSaveError('Sin conexión. Conectate para registrar la entrega o el cobro. No se guardó.');
      return;
    }

    if (!validate()) return;

    savingRef.current = true;
    setSaving(true);
    setSaveError('');
    setUnknownOutcome(false);

    const payload = {
      saleId: String(saleId),
      operationId: operationIdRef.current,
      amountCents: toCents(collected),
      method: collected > 0 ? method : undefined,
      cashCents: method === 'Efectivo + transferencia' && cash.trim() !== '' ? toCents(cash) : undefined,
      transferCents: method === 'Efectivo + transferencia' && transfer.trim() !== '' ? toCents(transfer) : undefined
    };

    try {
      await apiClient.post(`/currentAccount/${clientId}/payments`, payload);

      setSaved(true);
      // Print starts only after the server confirmed the save.
      workflow.start({ mode: 'online', saleId: String(saleId) });
    } catch (error) {
      const response = error?.response;
      if (response) {
        const code = response.data?.error;

        if (code === 'VENTA_YA_ENTREGADA') {
          // Another device (or a lost projection) already registered it. Reloading shows the
          // delivered view instead of a form that can only fail again.
          await loadSale();
          return;
        }

        // The server answered: the operation was rejected and nothing was recorded.
        setSaveError(errorCopy(code));
      } else {
        // No answer: the outcome is unknown, so the next attempt must reuse the same identity.
        setUnknownOutcome(true);
        setSaveError('No se pudo confirmar si se guardó. Verificá su estado antes de reintentar.');
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={COLOR.primary} />
          <Text style={styles.mutedText}>Cargando venta…</Text>
        </View>
      </View>
    );
  }

  if (loadError || !sale) {
    return (
      <View style={styles.container}>
        <View style={styles.centered}>
          <Icon name="alert-circle-outline" size={40} color={COLOR.danger} />
          <Text style={styles.errorTitle}>No se pudo cargar la venta. Intentá nuevamente.</Text>
          <Pressable accessibilityRole="button" style={styles.primaryButton} onPress={loadSale}>
            <Text style={styles.primaryButtonText}>Reintentar</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (!clientId) {
    return (
      <View style={styles.container}>
        <View style={styles.centered}>
          <Icon name="account-alert-outline" size={40} color={COLOR.danger} />
          <Text style={styles.errorTitle}>
            La venta no tiene un cliente vinculado. Asigná el cliente antes de continuar.
          </Text>
        </View>
      </View>
    );
  }

  if (saved) {
    return (
      <View style={styles.container}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.card}>
            <Icon name="check-circle" size={36} color={COLOR.success} />
            <Text style={styles.savedTitle}>Entrega y pago guardados. Imprimiendo ticket…</Text>
            <Text style={styles.mutedText}>
              Si falla la impresión, la entrega y el pago siguen guardados.
            </Text>
            <Pressable
              accessibilityRole="button"
              style={styles.secondaryButton}
              onPress={() => workflow.start({ mode: 'online', saleId: String(saleId) })}
            >
              <Text style={styles.secondaryButtonText}>Reintentar impresión</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              style={styles.primaryButton}
              onPress={onClose}
            >
              <Text style={styles.primaryButtonText}>Cerrar / Terminar</Text>
            </Pressable>
          </View>
        </ScrollView>
      </View>
    );
  }

  // The server state is the guard against a second collection: once the sale is delivered,
  // this screen cannot submit again — including after reloading to resolve an unknown verdict.
  // `!== 'pending'` also keeps a legacy sale (no delivery state at all) out of this form.
  if (sale.deliveryStatus !== 'pending') {
    return (
      <View style={styles.container}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.card}>
            <Icon name="check-circle" size={36} color={COLOR.primary} />
            <Text style={styles.savedTitle}>La entrega de esta venta ya está registrada</Text>
            <Text style={styles.mutedText}>
              No se puede volver a registrar. Podés imprimir el ticket si hace falta.
            </Text>
            <Pressable
              accessibilityRole="button"
              style={styles.secondaryButton}
              onPress={() => workflow.start({ mode: 'online', saleId: String(saleId) })}
            >
              <Text style={styles.secondaryButtonText}>Reintentar impresión</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              style={styles.primaryButton}
              onPress={onClose}
            >
              <Text style={styles.primaryButtonText}>Cerrar / Terminar</Text>
            </Pressable>
          </View>
        </ScrollView>
      </View>
    );
  }

  const offline = !isConnected;

  return (
    <View style={styles.container}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {offline && (
            <View style={styles.bannerWarning}>
              <Text style={styles.bannerText}>
                Sin conexión. Conectate para registrar la entrega o el cobro. No se guardó.
              </Text>
            </View>
          )}

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Venta</Text>
            <Text style={styles.clientName}>{sale.cliente ?? 'Sin cliente'}</Text>
            <View style={styles.row}>
              <Text style={styles.mutedText}>Importe</Text>
              <Text style={styles.valueText}>{money(amountDue)}</Text>
            </View>
            <View style={styles.row}>
              <Text style={styles.mutedText}>Estado</Text>
              <Text style={styles.valueText}>
                {sale.deliveryStatus === 'delivered' ? 'Entregada' : 'Pendiente de entrega'}
              </Text>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Cobro</Text>
            <View style={styles.optionGroup} accessibilityRole="radiogroup">
              {[
                { key: OUTCOME_TOTAL, label: 'Pago total' },
                { key: OUTCOME_PARTIAL, label: 'Pago parcial' },
                { key: OUTCOME_NONE, label: 'Sin pago' }
              ].map((option) => (
                <Pressable
                  key={option.key}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: outcome === option.key }}
                  onPress={() => {
                    setOutcome(option.key);
                    setFieldErrors({});
                    setSaveError('');
                  }}
                  style={[styles.option, outcome === option.key && styles.optionSelected]}
                >
                  <Text style={[styles.optionText, outcome === option.key && styles.optionTextSelected]}>
                    {option.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            {outcome === OUTCOME_PARTIAL && (
              <View style={styles.field}>
                <Text style={styles.label}>Importe cobrado</Text>
                <TextInput
                  style={[styles.input, fieldErrors.amount && styles.inputError]}
                  keyboardType="decimal-pad"
                  value={amount}
                  onChangeText={(value) => {
                    setAmount(value);
                    setFieldErrors((prev) => ({ ...prev, amount: undefined }));
                  }}
                  accessibilityLabel="Importe cobrado"
                  placeholder="0.00"
                  placeholderTextColor={COLOR.muted}
                />
                {fieldErrors.amount && <Text style={styles.fieldError}>{fieldErrors.amount}</Text>}
              </View>
            )}

            {outcome !== OUTCOME_NONE && (
              <View style={styles.field}>
                <Text style={styles.label}>Método</Text>
                <View style={styles.optionGroup} accessibilityRole="radiogroup">
                  {METHODS.map((option) => (
                    <Pressable
                      key={option}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: method === option }}
                      onPress={() => {
                        setMethod(option);
                        setFieldErrors({});
                      }}
                      style={[styles.option, method === option && styles.optionSelected]}
                    >
                      <Text style={[styles.optionText, method === option && styles.optionTextSelected]}>
                        {option}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}

            {outcome !== OUTCOME_NONE && method === 'Efectivo + transferencia' && (
              <View style={styles.field}>
                <Text style={styles.label}>Desglose (opcional)</Text>
                <View style={styles.splitRow}>
                  <TextInput
                    style={[styles.input, styles.splitInput, fieldErrors.split && styles.inputError]}
                    keyboardType="decimal-pad"
                    value={cash}
                    onChangeText={(value) => {
                      setCash(value);
                      setFieldErrors((prev) => ({ ...prev, split: undefined }));
                    }}
                    placeholder="Efectivo"
                    placeholderTextColor={COLOR.muted}
                    accessibilityLabel="Importe en efectivo"
                  />
                  <TextInput
                    style={[styles.input, styles.splitInput, fieldErrors.split && styles.inputError]}
                    keyboardType="decimal-pad"
                    value={transfer}
                    onChangeText={(value) => {
                      setTransfer(value);
                      setFieldErrors((prev) => ({ ...prev, split: undefined }));
                    }}
                    placeholder="Transferencia"
                    placeholderTextColor={COLOR.muted}
                    accessibilityLabel="Importe por transferencia"
                  />
                </View>
                {fieldErrors.split && <Text style={styles.fieldError}>{fieldErrors.split}</Text>}
              </View>
            )}

            <View style={styles.summary}>
              <View style={styles.row}>
                <Text style={styles.mutedText}>Cobrado</Text>
                <Text style={styles.valueText}>{money(collected)}</Text>
              </View>
              <View style={styles.row}>
                <Text style={styles.mutedText}>Queda pendiente</Text>
                <Text style={styles.valueText}>{money(remaining)}</Text>
              </View>
            </View>
          </View>

          {saveError !== '' && (
            <View style={styles.bannerError}>
              <Text style={styles.bannerText}>{saveError}</Text>
            </View>
          )}

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: saving }}
            disabled={saving}
            style={[styles.primaryButton, saving && styles.buttonDisabled]}
            onPress={submit}
          >
            {saving
              ? <ActivityIndicator color="#fff" />
              : (
                <Text style={styles.primaryButtonText}>
                  {outcome === OUTCOME_NONE
                    ? 'Entregado, agregado a CC e imprimir ticket'
                    : 'Confirmar entrega y cobro'}
                </Text>
              )}
          </Pressable>

          {unknownOutcome && (
            <Pressable
              accessibilityRole="button"
              style={styles.secondaryButton}
              onPress={loadSale}
            >
              <Text style={styles.secondaryButtonText}>Verificar estado de la venta</Text>
            </Pressable>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLOR.background },
  flex: { flex: 1 },
  content: { padding: 16, gap: 12 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  card: { backgroundColor: COLOR.card, borderRadius: 16, padding: 16, gap: 10 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: COLOR.text },
  clientName: { fontSize: 18, fontWeight: '600', color: COLOR.text },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  mutedText: { color: COLOR.muted, fontSize: 14 },
  valueText: { color: COLOR.text, fontSize: 15, fontWeight: '600' },
  optionGroup: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: {
    borderWidth: 1,
    borderColor: COLOR.border,
    borderRadius: 999,
    paddingVertical: 10,
    paddingHorizontal: 14,
    minHeight: 48,
    justifyContent: 'center'
  },
  optionSelected: { borderColor: COLOR.primary, backgroundColor: '#e8eefc' },
  optionText: { color: COLOR.text, fontSize: 14 },
  optionTextSelected: { color: COLOR.primary, fontWeight: '700' },
  field: { gap: 6, marginTop: 4 },
  label: { color: COLOR.text, fontSize: 14, fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderColor: COLOR.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    minHeight: 48,
    color: COLOR.text,
    backgroundColor: '#fff'
  },
  inputError: { borderColor: COLOR.danger },
  fieldError: { color: COLOR.danger, fontSize: 13 },
  splitRow: { flexDirection: 'row', gap: 8 },
  splitInput: { flex: 1 },
  summary: { marginTop: 8, gap: 4, borderTopWidth: 1, borderTopColor: COLOR.border, paddingTop: 10 },
  primaryButton: {
    backgroundColor: COLOR.primary,
    borderRadius: 14,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    marginTop: 4
  },
  primaryButtonText: { color: '#fff', fontSize: 16, fontWeight: '700', textAlign: 'center' },
  buttonDisabled: { opacity: 0.6 },
  secondaryButton: {
    borderWidth: 1,
    borderColor: COLOR.primary,
    borderRadius: 14,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    marginTop: 8
  },
  secondaryButtonText: { color: COLOR.primary, fontSize: 15, fontWeight: '600' },
  bannerWarning: { backgroundColor: '#fff4e5', borderRadius: 12, padding: 12 },
  bannerError: { backgroundColor: '#fdecea', borderRadius: 12, padding: 12 },
  bannerText: { color: COLOR.danger, fontSize: 14 },
  savedTitle: { fontSize: 18, fontWeight: '700', color: COLOR.success },
  errorTitle: { color: COLOR.text, fontSize: 16, textAlign: 'center' }
});
