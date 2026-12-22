import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import ScreenHeader from '../components/ScreenHeader';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import apiClient from '../utils/client';
import useInternetStatus from '../hooks/useInternetStatus';

// CCA-MOB-02: administrator current-account list.
// Amounts arrive in integer cents from the API (D37); the app only formats them.
//
// The list window shows summary cards for the whole account (total pending, accounts with a
// balance and pending sales) and one card per customer with the ledger data the API returns:
// pending sales count, oldest debt date, last payment date and the client's contact fields
// when present.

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

export default function CurrentAccounts({ navigation }) {
  const [accounts, setAccounts] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [denied, setDenied] = useState(false);
  const [query, setQuery] = useState('');
  const isConnected = useInternetStatus();

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    setDenied(false);

    try {
      const response = await apiClient.get('/currentAccount');
      setAccounts(Array.isArray(response.data) ? response.data : []);
    } catch (error) {
      console.error('[CurrentAccounts] load', error);
      if (error?.response?.status === 403) {
        setDenied(true);
      } else {
        setLoadError(true);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  // Reload on focus so balances and summary cards reflect a payment made from the detail.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const visible = useMemo(() => {
    const list = accounts ?? [];
    const term = query.trim().toLowerCase();

    // The default view is what still owes money, which is what the ticket's empty state means.
    // Searching covers every account, so a settled customer can still be found.
    if (term === '') return list.filter((account) => account.balanceCents > 0);

    return list.filter((account) =>
      String(account.clientName ?? '').toLowerCase().includes(term)
    );
  }, [accounts, query]);

  // Summary cards reflect every open account, independent of the search box.
  const summary = useMemo(() => {
    const open = (accounts ?? []).filter((account) => account.balanceCents > 0);
    return {
      totalPendingCents: open.reduce((total, account) => total + (Number(account.balanceCents) || 0), 0),
      openAccounts: open.length,
      openSales: open.reduce((total, account) => total + (Number(account.openSalesCount) || 0), 0)
    };
  }, [accounts]);

  const renderHeader = () => (
    <ScreenHeader title="Cuentas corrientes" onBack={() => navigation.goBack()} />
  );

  if (loading) {
    return (
      <View style={styles.container}>
        {renderHeader()}
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={COLOR.primary} />
          <Text style={styles.mutedText}>Cargando cuentas corrientes…</Text>
        </View>
      </View>
    );
  }

  if (denied) {
    return (
      <View style={styles.container}>
        {renderHeader()}
        <View style={styles.centered}>
          <Icon name="lock-outline" size={40} color={COLOR.danger} />
          <Text style={styles.errorTitle}>No tenés permiso para ver cuentas corrientes.</Text>
        </View>
      </View>
    );
  }

  if (loadError) {
    return (
      <View style={styles.container}>
        {renderHeader()}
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

  const hasAccounts = Array.isArray(accounts) && accounts.length > 0;

  return (
    <View style={styles.container}>
      {renderHeader()}
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {!isConnected && (
          <View style={styles.banner}>
            <Text style={styles.bannerText}>Sin conexión. No se puede consultar el saldo actual.</Text>
          </View>
        )}

        <View style={styles.searchBox}>
          <Icon name="magnify" size={20} color={COLOR.muted} />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="Buscar cliente"
            placeholderTextColor={COLOR.muted}
            accessibilityLabel="Buscar cliente"
          />
        </View>

        {hasAccounts && (
          <View style={styles.summaryGrid}>
            <View style={styles.summaryCardPrimary}>
              <View style={styles.summaryIconWrap}>
                <Icon name="cash-multiple" size={22} color={COLOR.danger} />
              </View>
              <View style={styles.summaryCardBody}>
                <Text style={styles.summaryLabel}>Total pendiente</Text>
                <Text style={styles.summaryValueDanger}>{money(summary.totalPendingCents)}</Text>
              </View>
            </View>

            <View style={styles.summaryRow}>
              <View style={styles.summaryCard}>
                <Text style={styles.summaryLabel}>Cuentas con saldo</Text>
                <Text style={styles.summaryValue}>{summary.openAccounts}</Text>
              </View>
              <View style={styles.summaryCard}>
                <Text style={styles.summaryLabel}>Ventas pendientes</Text>
                <Text style={styles.summaryValue}>{summary.openSales}</Text>
              </View>
            </View>
          </View>
        )}

        {visible.length === 0 && (
          <View style={styles.emptyCard}>
            <Icon name="account-search-outline" size={36} color={COLOR.muted} />
            <Text style={styles.emptyText}>
              {query.trim() === ''
                ? 'No hay cuentas pendientes.'
                : 'No encontramos clientes con ese nombre.'}
            </Text>
          </View>
        )}

        {visible.map((account) => {
          const openCount = typeof account.openSalesCount === 'number' ? account.openSalesCount : null;
          const openLabel = openCount === 0
            ? 'Sin ventas pendientes'
            : openCount === 1
              ? '1 venta pendiente'
              : `${openCount} ventas pendientes`;

          return (
            <View key={account.clientId} style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.clientName} numberOfLines={2}>
                  {account.clientName ?? 'Cliente sin nombre'}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Ver cuenta de ${account.clientName ?? 'cliente'}`}
                  style={styles.openButton}
                  onPress={() => navigation.navigate('CurrentAccountDetail', {
                    clientId: account.clientId,
                    clientName: account.clientName
                  })}
                >
                  <Text style={styles.openButtonText}>Ver cuenta</Text>
                </Pressable>
              </View>

              <Text style={styles.label}>Saldo pendiente</Text>
              <Text style={[styles.balance, account.balanceCents > 0 ? styles.balanceOpen : styles.balanceSettled]}>
                {account.balanceCents > 0 ? money(account.balanceCents) : 'Al día'}
              </Text>

              <View style={styles.divider} />

              <View style={styles.metaList}>
                {openCount !== null && (
                  <View style={styles.metaRow}>
                    <View style={styles.metaItem}>
                      <Icon name="clipboard-text-outline" size={16} color={COLOR.muted} />
                      <Text style={styles.metaText}>{openLabel}</Text>
                    </View>
                    {account.oldestDebtDate && (
                      <View style={styles.metaItem}>
                        <Icon name="calendar-clock" size={16} color={COLOR.muted} />
                        <Text style={styles.metaText}>
                          Deuda más antigua: {formatDate(account.oldestDebtDate)}
                        </Text>
                      </View>
                    )}
                  </View>
                )}

                {account.lastPaymentDate && (
                  <View style={styles.metaRow}>
                    <View style={styles.metaItem}>
                      <Icon name="cash-check" size={16} color={COLOR.muted} />
                      <Text style={styles.metaText}>
                        Último pago: {formatDate(account.lastPaymentDate)}
                      </Text>
                    </View>
                  </View>
                )}

                {(account.clientPhone || account.clientAddress) && (
                  <View style={styles.metaRow}>
                    {account.clientPhone && (
                      <View style={styles.metaItem}>
                        <Icon name="phone-outline" size={16} color={COLOR.muted} />
                        <Text style={styles.metaText}>{account.clientPhone}</Text>
                      </View>
                    )}
                    {account.clientAddress && (
                      <View style={[styles.metaItem, styles.metaItemGrow]}>
                        <Icon name="map-marker-outline" size={16} color={COLOR.muted} />
                        <Text style={styles.metaText} numberOfLines={1}>{account.clientAddress}</Text>
                      </View>
                    )}
                  </View>
                )}
              </View>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLOR.background },
  content: { padding: 16, gap: 12 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLOR.card,
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 48
  },
  searchInput: { flex: 1, color: COLOR.text, fontSize: 15 },
  summaryGrid: { gap: 8 },
  summaryRow: { flexDirection: 'row', gap: 8 },
  summaryCardPrimary: {
    backgroundColor: COLOR.card,
    borderRadius: 16,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12
  },
  summaryIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#fdecea',
    alignItems: 'center',
    justifyContent: 'center'
  },
  summaryCardBody: { flex: 1 },
  summaryCard: {
    flex: 1,
    backgroundColor: COLOR.card,
    borderRadius: 16,
    padding: 12,
    gap: 2
  },
  summaryLabel: { fontSize: 12, color: COLOR.muted },
  summaryValue: { fontSize: 20, fontWeight: '700', color: COLOR.text },
  summaryValueDanger: { fontSize: 24, fontWeight: '700', color: COLOR.danger },
  card: { backgroundColor: COLOR.card, borderRadius: 16, padding: 16, gap: 4 },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12
  },
  clientName: { flex: 1, fontSize: 17, fontWeight: '700', color: COLOR.text },
  label: { fontSize: 13, color: COLOR.muted, marginTop: 6 },
  balance: { fontSize: 20, fontWeight: '700' },
  balanceOpen: { color: COLOR.danger },
  balanceSettled: { color: COLOR.success },
  openButton: {
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: '#e8eefc',
    alignItems: 'center',
    justifyContent: 'center'
  },
  openButtonText: { color: COLOR.primary, fontWeight: '700' },
  divider: { height: 1, backgroundColor: COLOR.border, marginVertical: 10 },
  metaList: { gap: 6 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: '100%' },
  metaItemGrow: { flexShrink: 1 },
  metaText: { color: COLOR.muted, fontSize: 13, flexShrink: 1 },
  emptyCard: {
    backgroundColor: COLOR.card,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    gap: 10
  },
  emptyText: { color: COLOR.muted, fontSize: 15, textAlign: 'center' },
  banner: { backgroundColor: '#fff4e5', borderRadius: 12, padding: 12 },
  bannerText: { color: COLOR.danger, fontSize: 14 },
  errorTitle: { color: COLOR.text, fontSize: 16, textAlign: 'center' },
  mutedText: { color: COLOR.muted, fontSize: 14 },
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
