import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import ScreenHeader from '../components/ScreenHeader';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import apiClient from '../utils/client';

// CCA-MOB-02: account detail. Outstanding sales are oldest first, straight from the API
// (the ledger already orders them), with original, paid and remaining amounts in cents.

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

const formatDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

export default function CurrentAccountDetail({ navigation, route }) {
  const clientId = route?.params?.clientId;

  const [account, setAccount] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [denied, setDenied] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    setNotFound(false);
    setDenied(false);

    try {
      const response = await apiClient.get(`/currentAccount/${clientId}`);
      setAccount(response.data);
    } catch (error) {
      const status = error?.response?.status;
      console.error('[CurrentAccountDetail] load', status);
      if (status === 403) {
        setDenied(true);
      } else if (status === 404) {
        setNotFound(true);
      } else {
        setLoadError(true);
      }
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  // Reload on focus so the balance updates after returning from a payment.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const renderHeader = () => (
    <ScreenHeader title="Cuenta corriente" onBack={() => navigation.goBack()} />
  );

  if (loading) {
    return (
      <View style={styles.container}>
        {renderHeader()}
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={COLOR.primary} />
          <Text style={styles.mutedText}>Cargando cuenta…</Text>
        </View>
      </View>
    );
  }

  const state = denied
    ? { icon: 'lock-outline', text: 'No tenés permiso para ver cuentas corrientes.' }
    : notFound
      ? { icon: 'account-off-outline', text: 'No hay una cuenta corriente para este cliente.' }
      : loadError
        ? { icon: 'alert-circle-outline', text: 'No se pudieron cargar las cuentas. Intentá nuevamente.' }
        : null;

  if (state) {
    return (
      <View style={styles.container}>
        {renderHeader()}
        <View style={styles.centered}>
          <Icon name={state.icon} size={40} color={COLOR.danger} />
          <Text style={styles.errorTitle}>{state.text}</Text>
          {!denied && !notFound && (
            <Pressable accessibilityRole="button" style={styles.primaryButton} onPress={load}>
              <Text style={styles.primaryButtonText}>Reintentar</Text>
            </Pressable>
          )}
        </View>
      </View>
    );
  }

  const charges = account?.charges ?? [];
  const outstanding = charges.filter((charge) => charge.status === 'open');
  const settled = account?.balanceCents === 0;

  return (
    <View style={styles.container}>
      {renderHeader()}
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <Text style={styles.clientName}>{account?.clientName ?? 'Cliente sin nombre'}</Text>
          <Text style={styles.label}>{settled ? 'Estado' : 'Saldo pendiente'}</Text>
          <Text style={[styles.balance, settled ? styles.balanceSettled : styles.balanceOpen]}>
            {settled ? 'Al día' : money(account?.balanceCents)}
          </Text>
          <Text style={styles.mutedText}>
            {outstanding.length === 1
              ? '1 venta pendiente'
              : `${outstanding.length} ventas pendientes`}
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Ventas</Text>

          {charges.length === 0 && (
            <Text style={styles.mutedText}>No hay ventas asociadas a esta cuenta.</Text>
          )}

          {charges.map((charge, index) => (
            <View key={`${charge.saleId}-${index}`} style={[styles.chargeRow, index > 0 && styles.chargeDivider]}>
              <View style={styles.chargeHeader}>
                <Text style={styles.chargeDate}>{formatDate(charge.date)}</Text>
                <Text style={[styles.chargeStatus, charge.status === 'open' ? styles.statusOpen : styles.statusSettled]}>
                  {charge.status === 'open' ? 'Pendiente' : 'Pagada'}
                </Text>
              </View>
              <View style={styles.chargeAmounts}>
                <Text style={styles.amountText}>Original {money(charge.amountCents)}</Text>
                <Text style={styles.amountText}>Pagado {money(charge.paidCents)}</Text>
                <Text style={[styles.remainingText, charge.remainingCents > 0 && styles.remainingOpen]}>
                  Resta {money(charge.remainingCents)}
                </Text>
              </View>
            </View>
          ))}
        </View>

        {settled ? (
          <Text style={styles.mutedText}>No hay saldo pendiente en esta cuenta.</Text>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Registrar pago"
            style={styles.primaryButton}
            onPress={() => navigation.navigate('RegisterPayment', {
              clientId,
              clientName: account?.clientName
            })}
          >
            <Text style={styles.primaryButtonText}>Registrar pago</Text>
          </Pressable>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLOR.background },
  content: { padding: 16, gap: 12 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  card: { backgroundColor: COLOR.card, borderRadius: 16, padding: 16, gap: 6 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: COLOR.text, marginBottom: 4 },
  clientName: { fontSize: 20, fontWeight: '700', color: COLOR.text },
  label: { fontSize: 13, color: COLOR.muted, marginTop: 8 },
  balance: { fontSize: 26, fontWeight: '700' },
  balanceOpen: { color: COLOR.danger },
  balanceSettled: { color: COLOR.success },
  mutedText: { color: COLOR.muted, fontSize: 14 },
  chargeRow: { paddingVertical: 10, gap: 6 },
  chargeDivider: { borderTopWidth: 1, borderTopColor: COLOR.border },
  chargeHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chargeDate: { color: COLOR.text, fontSize: 14, fontWeight: '600' },
  chargeStatus: { fontSize: 13, fontWeight: '700' },
  statusOpen: { color: COLOR.danger },
  statusSettled: { color: COLOR.success },
  chargeAmounts: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  amountText: { color: COLOR.muted, fontSize: 13 },
  remainingText: { color: COLOR.text, fontSize: 13, fontWeight: '600' },
  remainingOpen: { color: COLOR.danger },
  errorTitle: { color: COLOR.text, fontSize: 16, textAlign: 'center' },
  primaryButton: {
    backgroundColor: COLOR.primary,
    borderRadius: 14,
    minHeight: 48,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center'
  },
  primaryButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' }
});
