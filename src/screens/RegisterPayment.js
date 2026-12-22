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
import ScreenHeader from '../components/ScreenHeader';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import apiClient from '../utils/client';
import useInternetStatus from '../hooks/useInternetStatus';

// CCA-MOB-03: record a later payment. The API allocates oldest-first (D38) and returns the
// confirmed allocation plus the receipt data; the app never calculates an allocation (D36).
// A retry after an unknown verdict reuses the same operationId, so the server answers with
// the original payment instead of a second collection.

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

const money = (cents) => {
  const value = Number(cents);
  return Number.isFinite(value) ? `$${(value / 100).toFixed(2)}` : '$0.00';
};

const toCents = (value) => Math.round(Number(value) * 100);

const buildOperationId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

const errorCopy = (code) => {
  switch (code) {
    case 'PAGO_EXCEDE_DEUDA':
      return 'El importe supera la deuda total del cliente. Revisá el monto antes de continuar.';
    case 'CUENTA_NO_ENCONTRADA':
      return 'No hay una cuenta corriente para este cliente.';
    case 'SPLIT_INCOMPLETO':
      return 'Completá ambos importes para registrar el desglose.';
    case 'SPLIT_NO_SUMA':
      return 'Los importes en efectivo y transferencia deben sumar el total cobrado.';
    default:
      return 'No se pudo registrar el pago. Conservamos los datos para reintentar.';
  }
};

export default function RegisterPayment({ navigation, route }) {
  const clientId = route?.params?.clientId;

  const [account, setAccount] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState(METHODS[0]);
  const [cash, setCash] = useState('');
  const [transfer, setTransfer] = useState('');

  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState(null);
  const [saveError, setSaveError] = useState('');
  const [unknownOutcome, setUnknownOutcome] = useState(false);

  const isConnected = useInternetStatus();
  const operationIdRef = useRef(buildOperationId());
  const savingRef = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const response = await apiClient.get(`/currentAccount/${clientId}`);
      setAccount(response.data);
    } catch (error) {
      console.error('[RegisterPayment] load', error?.response?.status);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => {
    load();
  }, [load]);

  const balanceCents = Number(account?.balanceCents ?? 0);
  const parsedAmount = parseFloat(amount);
  const collectedCents = Number.isFinite(parsedAmount) ? toCents(parsedAmount) : 0;

  const remainingPreview = useMemo(
    () => Math.max(0, balanceCents - collectedCents),
    [balanceCents, collectedCents]
  );

  const validate = () => {
    const errors = {};

    if (!Number.isFinite(parsedAmount) || collectedCents <= 0) {
      errors.amount = 'Ingresá un importe mayor que $0.';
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
            cashCents + transferCents !== collectedCents) {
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
      setSaveError('Sin conexión. Conectate para registrar el cobro. No se guardó.');
      return;
    }

    if (!validate()) return;

    savingRef.current = true;
    setSaving(true);
    setSaveError('');
    setUnknownOutcome(false);

    try {
      const response = await apiClient.post(`/currentAccount/${clientId}/payments`, {
        operationId: operationIdRef.current,
        amountCents: collectedCents,
        method,
        cashCents: method === 'Efectivo + transferencia' && cash.trim() !== '' ? toCents(cash) : undefined,
        transferCents: method === 'Efectivo + transferencia' && transfer.trim() !== '' ? toCents(transfer) : undefined
      });

      setResult(response.data);
    } catch (error) {
      const response = error?.response;
      if (response) {
        setSaveError(errorCopy(response.data?.error));
      } else {
        setUnknownOutcome(true);
        setSaveError('No se pudo confirmar si el pago se guardó. Verificá su estado antes de reintentar.');
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const renderHeader = (title) => (
    <ScreenHeader title={title} onBack={() => navigation.goBack()} />
  );

  if (loading) {
    return (
      <View style={styles.container}>
        {renderHeader('Registrar pago')}
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={COLOR.primary} />
          <Text style={styles.mutedText}>Cargando saldo y datos de pago…</Text>
        </View>
      </View>
    );
  }

  if (loadError) {
    return (
      <View style={styles.container}>
        {renderHeader('Registrar pago')}
        <View style={styles.centered}>
          <Icon name="alert-circle-outline" size={40} color={COLOR.danger} />
          <Text style={styles.errorTitle}>No se pudieron cargar las cuentas. Intentá nuevamente.</Text>
          <Pressable accessibilityRole="button" style={styles.primaryButton} onPress={load}>
            <Text style={styles.primaryButtonText}>Reintentar</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (submittedResult(result)) {
    const receipt = result.receipt;
    return (
      <View style={styles.container}>
        {renderHeader('Pago registrado')}
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.card}>
            <Icon name="check-circle" size={36} color={COLOR.success} />
            <Text style={styles.resultTitle}>Pago registrado</Text>
            <Text style={styles.mutedText}>Pago guardado y aplicado a las deudas más antiguas.</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Asignación confirmada</Text>
            {(receipt?.allocations ?? []).map((allocation) => (
              <View key={allocation.saleId} style={styles.row}>
                <Text style={styles.mutedText}>Venta {String(allocation.saleId).slice(-6)}</Text>
                <Text style={styles.valueText}>{money(allocation.amountCents)}</Text>
              </View>
            ))}
            <View style={styles.row}>
              <Text style={styles.mutedText}>Saldo resultante</Text>
              <Text style={styles.valueText}>{money(receipt?.balanceCents ?? result.balanceCents)}</Text>
            </View>
          </View>

          {receipt && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Comprobante de pago</Text>
              <View style={styles.row}>
                <Text style={styles.mutedText}>Cliente</Text>
                <Text style={styles.valueText}>{receipt.clientName ?? '—'}</Text>
              </View>
              <View style={styles.row}>
                <Text style={styles.mutedText}>Importe</Text>
                <Text style={styles.valueText}>{money(receipt.amountCents)}</Text>
              </View>
              <View style={styles.row}>
                <Text style={styles.mutedText}>Método</Text>
                <Text style={styles.valueText}>{receipt.method}</Text>
              </View>
              {receipt.cashCents != null && (
                <View style={styles.row}>
                  <Text style={styles.mutedText}>Efectivo</Text>
                  <Text style={styles.valueText}>{money(receipt.cashCents)}</Text>
                </View>
              )}
              {receipt.transferCents != null && (
                <View style={styles.row}>
                  <Text style={styles.mutedText}>Transferencia</Text>
                  <Text style={styles.valueText}>{money(receipt.transferCents)}</Text>
                </View>
              )}
              <Text style={styles.pendingLabel}>Ventas pendientes</Text>
              {(receipt.outstanding ?? []).length === 0 && (
                <Text style={styles.mutedText}>No hay saldo pendiente en esta cuenta.</Text>
              )}
              {(receipt.outstanding ?? []).map((entry) => (
                <View key={entry.saleId} style={styles.row}>
                  <Text style={styles.mutedText}>{new Date(entry.date).toLocaleDateString('es-AR')}</Text>
                  <Text style={styles.valueText}>{money(entry.remainingCents)}</Text>
                </View>
              ))}
            </View>
          )}

          <Pressable accessibilityRole="button" style={styles.primaryButton} onPress={() => navigation.goBack()}>
            <Text style={styles.primaryButtonText}>Cerrar / Terminar</Text>
          </Pressable>
        </ScrollView>
      </View>
    );
  }

  const noBalance = balanceCents <= 0;

  return (
    <View style={styles.container}>
      {renderHeader('Registrar pago')}
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {!isConnected && (
            <View style={styles.bannerWarning}>
              <Text style={styles.bannerText}>
                Sin conexión. Conectate para registrar el cobro. No se guardó.
              </Text>
            </View>
          )}

          <View style={styles.card}>
            <Text style={styles.clientName}>{account?.clientName ?? 'Cliente'}</Text>
            <Text style={styles.label}>Saldo pendiente</Text>
            <Text style={[styles.balance, !noBalance && styles.balanceOpen]}>
              {noBalance ? 'Al día' : money(balanceCents)}
            </Text>
            {noBalance && (
              <Text style={styles.mutedText}>No hay saldo pendiente en esta cuenta.</Text>
            )}
          </View>

          {!noBalance && (
            <>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Cobro</Text>
                <Text style={styles.fifoRule}>Se aplicará primero a la deuda más antigua.</Text>

                <View style={styles.field}>
                  <Text style={styles.label}>Importe</Text>
                  <TextInput
                    style={[styles.input, fieldErrors.amount && styles.inputError]}
                    keyboardType="decimal-pad"
                    value={amount}
                    onChangeText={(value) => {
                      setAmount(value);
                      setFieldErrors((prev) => ({ ...prev, amount: undefined }));
                    }}
                    placeholder="0.00"
                    placeholderTextColor={COLOR.muted}
                    accessibilityLabel="Importe"
                  />
                  {fieldErrors.amount && <Text style={styles.fieldError}>{fieldErrors.amount}</Text>}
                </View>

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

                {method === 'Efectivo + transferencia' && (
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
                    <Text style={styles.valueText}>{money(collectedCents)}</Text>
                  </View>
                  <View style={styles.row}>
                    <Text style={styles.mutedText}>Queda pendiente</Text>
                    <Text style={styles.valueText}>{money(remainingPreview)}</Text>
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
                  : <Text style={styles.primaryButtonText}>Registrar pago</Text>}
              </Pressable>

              {unknownOutcome && (
                <Pressable accessibilityRole="button" style={styles.secondaryButton} onPress={load}>
                  <Text style={styles.secondaryButtonText}>Verificar estado de la cuenta</Text>
                </Pressable>
              )}
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

// The API answers 200 for both a first submission and a replay; both carry the same result.
const submittedResult = (value) => Boolean(value && (value.status === 'created' || value.status === 'replayed'));

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLOR.background },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Platform.OS === 'ios' ? 52 : 24,
    paddingBottom: 16,
    paddingHorizontal: 12,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24
  },
  backButton: { padding: 8 },
  headerSpacer: { width: 40 },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '700' },
  content: { padding: 16, gap: 12 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  card: { backgroundColor: COLOR.card, borderRadius: 16, padding: 16, gap: 8 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: COLOR.text },
  clientName: { fontSize: 19, fontWeight: '700', color: COLOR.text },
  label: { fontSize: 13, color: COLOR.muted, marginTop: 6 },
  balance: { fontSize: 24, fontWeight: '700', color: COLOR.text },
  balanceOpen: { color: COLOR.danger },
  fifoRule: { color: COLOR.text, fontSize: 14, fontWeight: '600' },
  field: { gap: 6, marginTop: 4 },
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
  splitRow: { flexDirection: 'row', gap: 8 },
  splitInput: { flex: 1 },
  summary: { marginTop: 8, gap: 4, borderTopWidth: 1, borderTopColor: COLOR.border, paddingTop: 10 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  mutedText: { color: COLOR.muted, fontSize: 14, flexShrink: 1 },
  valueText: { color: COLOR.text, fontSize: 15, fontWeight: '600' },
  pendingLabel: { color: COLOR.text, fontSize: 14, fontWeight: '700', marginTop: 6 },
  resultTitle: { fontSize: 18, fontWeight: '700', color: COLOR.success },
  primaryButton: {
    backgroundColor: COLOR.primary,
    borderRadius: 14,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16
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
    marginTop: 4
  },
  secondaryButtonText: { color: COLOR.primary, fontSize: 15, fontWeight: '600' },
  bannerWarning: { backgroundColor: '#fff4e5', borderRadius: 12, padding: 12 },
  bannerError: { backgroundColor: '#fdecea', borderRadius: 12, padding: 12 },
  bannerText: { color: COLOR.danger, fontSize: 14 },
  errorTitle: { color: COLOR.text, fontSize: 16, textAlign: 'center' }
});
