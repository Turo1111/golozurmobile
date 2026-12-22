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
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { useFocusEffect } from '@react-navigation/native';
import ScreenHeader from '../components/ScreenHeader';
import apiClient from '../utils/client';

// CCA-MOB-05: pending sales window. Lists the sales whose delivery or collection is still
// unresolved (server state, not local memory) and lets the administrator resolve each one
// through the same delivery screen used everywhere else.
//
// Filters run over the loaded list: free-text client search, who created the sale, a date
// range, and the payment status.

const COLOR = {
  text: '#1f2933',
  muted: '#6b7280',
  danger: '#b42318',
  card: '#ffffff',
  background: '#f5f7fa',
  border: '#e4e7eb'
};

const money = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? `$${number.toFixed(2)}` : '$0.00';
};

const formatDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

const RANGES = [
  { key: 'all', label: 'Todo' },
  { key: 'today', label: 'Hoy' },
  { key: '7d', label: '7 días' },
  { key: '30d', label: '30 días' }
];

const PAYMENTS = [
  { key: 'all', label: 'Todos' },
  { key: 'unpaid', label: 'Sin pago' },
  { key: 'partial', label: 'Parcial' },
  { key: 'paid', label: 'Pagado' }
];

const startOfRange = (key) => {
  const now = new Date();
  if (key === 'today') {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  }
  if (key === '7d') return now.getTime() - 7 * 24 * 60 * 60 * 1000;
  if (key === '30d') return now.getTime() - 30 * 24 * 60 * 60 * 1000;
  return null;
};

const Chip = ({ label, active, onPress }) => (
  <Pressable
    accessibilityRole="button"
    accessibilityState={{ selected: active }}
    onPress={onPress}
    style={[styles.chip, active && styles.chipActive]}
  >
    <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
  </Pressable>
);

export default function PendingSales({ navigation }) {
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const [search, setSearch] = useState('');
  const [userFilter, setUserFilter] = useState('all');
  const [rangeFilter, setRangeFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [showFilters, setShowFilters] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const response = await apiClient.post('/sale/skip', { skip: 0, limit: 100 });
      const list = Array.isArray(response.data?.array) ? response.data.array : [];
      const pending = list
        .filter((sale) => sale.deliveryStatus === 'pending' && sale.estado !== 'Cancelado')
        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
      setSales(pending);
    } catch (error) {
      console.error('[PendingSales] load', error?.response?.status);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  // Reload on focus: after resolving a sale the list must reflect the server state.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const users = useMemo(() => {
    const set = new Set();
    sales.forEach((sale) => { if (sale.userCreate) set.add(sale.userCreate); });
    return Array.from(set).sort((a, b) => String(a).localeCompare(String(b)));
  }, [sales]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const from = startOfRange(rangeFilter);

    return sales.filter((sale) => {
      if (term !== '' && !String(sale.cliente ?? '').toLowerCase().includes(term)) return false;
      if (userFilter !== 'all' && sale.userCreate !== userFilter) return false;
      if (paymentFilter !== 'all' && (sale.paymentStatus ?? 'unpaid') !== paymentFilter) return false;
      if (from !== null && new Date(sale.createdAt).getTime() < from) return false;
      return true;
    });
  }, [sales, search, userFilter, rangeFilter, paymentFilter]);

  const hasFilters = search.trim() !== '' || userFilter !== 'all' || rangeFilter !== 'all' || paymentFilter !== 'all';
  const activeFilterCount =
    (search.trim() !== '' ? 1 : 0) +
    (userFilter !== 'all' ? 1 : 0) +
    (rangeFilter !== 'all' ? 1 : 0) +
    (paymentFilter !== 'all' ? 1 : 0);

  const clearFilters = () => {
    setSearch('');
    setUserFilter('all');
    setRangeFilter('all');
    setPaymentFilter('all');
  };

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Ventas pendientes"
        onBack={() => navigation.goBack()}
        right={(
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={activeFilterCount > 0 ? `Filtros, ${activeFilterCount} activos` : 'Filtros'}
            onPress={() => setShowFilters((value) => !value)}
            style={styles.filterButton}
          >
            <Icon name="filter-variant" size={20} color="#fff" />
            {activeFilterCount > 0 && (
              <View style={styles.filterBadge}>
                <Text style={styles.filterBadgeText}>{activeFilterCount}</Text>
              </View>
            )}
          </Pressable>
        )}
      />

      {loading && (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#2563eb" />
          <Text style={styles.mutedText}>Cargando ventas pendientes…</Text>
        </View>
      )}

      {!loading && loadError && (
        <View style={styles.centered}>
          <Icon name="alert-circle-outline" size={40} color={COLOR.danger} />
          <Text style={styles.errorTitle}>
            No se pudo confirmar si hay ventas pendientes. Revisá la conexión.
          </Text>
          <Pressable accessibilityRole="button" style={styles.primaryButton} onPress={load}>
            <Text style={styles.primaryButtonText}>Reintentar</Text>
          </Pressable>
        </View>
      )}

      {!loading && !loadError && (
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.searchBox}>
            <Icon name="magnify" size={20} color={COLOR.muted} />
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder="Buscar cliente"
              placeholderTextColor={COLOR.muted}
              accessibilityLabel="Buscar cliente"
            />
          </View>

          {sales.length > 0 && showFilters && (
            <View style={styles.filters}>
              <Text style={styles.filterLabel}>Quién la creó</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
                <Chip label="Todos" active={userFilter === 'all'} onPress={() => setUserFilter('all')} />
                {users.map((user) => (
                  <Chip
                    key={user}
                    label={user}
                    active={userFilter === user}
                    onPress={() => setUserFilter(user)}
                  />
                ))}
              </ScrollView>

              <Text style={styles.filterLabel}>Fecha</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
                {RANGES.map((range) => (
                  <Chip
                    key={range.key}
                    label={range.label}
                    active={rangeFilter === range.key}
                    onPress={() => setRangeFilter(range.key)}
                  />
                ))}
              </ScrollView>

              <Text style={styles.filterLabel}>Estado de pago</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
                {PAYMENTS.map((payment) => (
                  <Chip
                    key={payment.key}
                    label={payment.label}
                    active={paymentFilter === payment.key}
                    onPress={() => setPaymentFilter(payment.key)}
                  />
                ))}
              </ScrollView>

              <View style={styles.filterFooter}>
                <Text style={styles.mutedText}>{filtered.length} de {sales.length}</Text>
                {hasFilters && (
                  <Pressable accessibilityRole="button" onPress={clearFilters} style={styles.clearButton}>
                    <Text style={styles.clearButtonText}>Limpiar filtros</Text>
                  </Pressable>
                )}
              </View>
            </View>
          )}

          {sales.length === 0 && (
            <View style={styles.emptyCard}>
              <Icon name="check-circle-outline" size={36} color="#067647" />
              <Text style={styles.emptyText}>No tenés ventas pendientes de resolver.</Text>
            </View>
          )}

          {sales.length > 0 && filtered.length === 0 && (
            <View style={styles.emptyCard}>
              <Icon name="filter-remove-outline" size={36} color={COLOR.muted} />
              <Text style={styles.emptyText}>No hay ventas pendientes con esos filtros.</Text>
            </View>
          )}

          {filtered.map((sale) => (
            <View key={sale._id} style={styles.card}>
              <View style={styles.cardTop}>
                <Text style={styles.clientName} numberOfLines={1}>{sale.cliente ?? 'Sin cliente'}</Text>
                <Text style={styles.amount}>{money(sale.total)}</Text>
              </View>
              <Text style={styles.meta}>
                {formatDate(sale.createdAt)}
                {sale.userCreate ? ` · ${sale.userCreate}` : ''}
                {' · '}Pendiente de entrega y cobro
              </Text>
              <View style={styles.actions}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Ver detalle de la venta de ${sale.cliente ?? 'cliente'}`}
                  style={styles.secondaryButton}
                  onPress={() => navigation.navigate('DetailsSale', { id: sale._id, name: sale.cliente })}
                >
                  <Text style={styles.secondaryButtonText}>Ver venta</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Resolver la venta de ${sale.cliente ?? 'cliente'}`}
                  style={styles.primaryButton}
                  onPress={() => navigation.navigate('RegisterDelivery', { id: sale._id })}
                >
                  <Text style={styles.primaryButtonText}>Resolver</Text>
                </Pressable>
              </View>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLOR.background },
  content: { padding: 16, gap: 12 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  emptyCard: {
    backgroundColor: COLOR.card,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    gap: 10
  },
  emptyText: { color: COLOR.muted, fontSize: 15, textAlign: 'center' },
  errorTitle: { color: COLOR.text, fontSize: 16, textAlign: 'center' },
  mutedText: { color: COLOR.muted, fontSize: 13 },
  filterButton: {
    padding: 8,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  filterBadge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  filterBadgeText: { color: '#2563eb', fontSize: 11, fontWeight: '700' },
  filters: {
    backgroundColor: COLOR.card,
    borderRadius: 16,
    padding: 12,
    gap: 8
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLOR.border,
    paddingHorizontal: 12,
    minHeight: 48
  },
  searchInput: { flex: 1, color: COLOR.text, fontSize: 15 },
  filterLabel: { color: COLOR.text, fontSize: 13, fontWeight: '700', marginTop: 4 },
  chipsRow: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
  chip: {
    borderWidth: 1,
    borderColor: COLOR.border,
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 12,
    minHeight: 40,
    justifyContent: 'center'
  },
  chipActive: { borderColor: '#2563eb', backgroundColor: '#e8eefc' },
  chipText: { color: COLOR.text, fontSize: 13 },
  chipTextActive: { color: '#2563eb', fontWeight: '700' },
  filterFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  clearButton: { paddingVertical: 6, paddingHorizontal: 8 },
  clearButtonText: { color: '#2563eb', fontSize: 13, fontWeight: '600' },
  card: {
    backgroundColor: COLOR.card,
    borderRadius: 16,
    padding: 16,
    gap: 8
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  clientName: { flex: 1, fontSize: 17, fontWeight: '700', color: COLOR.text },
  amount: { fontSize: 17, fontWeight: '700', color: COLOR.text },
  meta: { color: COLOR.muted, fontSize: 13 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  primaryButton: {
    flex: 1,
    backgroundColor: '#2563eb',
    borderRadius: 12,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16
  },
  primaryButtonText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  secondaryButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#2563eb',
    borderRadius: 12,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16
  },
  secondaryButtonText: { color: '#2563eb', fontSize: 15, fontWeight: '600' }
});
