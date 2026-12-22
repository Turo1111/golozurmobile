import { Modal, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import React, { useEffect, useRef, useState } from 'react'
import ScreenHeader from './ScreenHeader'
import ModalContainer from './ModalContainer'
import DeliveryForm from './DeliveryForm'
import usePermissionCheck from '../hooks/usePermissionCheck'
import Icon from 'react-native-vector-icons/Feather';
import ThermalPrintPanel from './ThermalPrintPanel';
import { useAppSelector } from '../redux/hook';
import { getBlockingAlert } from '../redux/alertSlice';
import { getLoading } from '../redux/loadingSlice';
import apiClient from '../utils/client';

const money = (value) => {
  const number = Number(value)
  return Number.isFinite(number) ? `$${number.toFixed(2)}` : '$0.00'
}

const buildOperationId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

const quickErrorCopy = (code) => {
  switch (code) {
    case 'PAGO_EXCEDE_DEUDA':
      return 'El importe supera la deuda total del cliente.'
    case 'VENTA_SIN_CLIENTE':
      return 'La venta no tiene un cliente vinculado.'
    case 'PORCENTAJE_NO_SOPORTADO':
    case 'TOTAL_INCONSISTENTE':
      return 'No se pudo validar el importe de la venta.'
    default:
      return 'No se pudo registrar la entrega y el pago. Intentá nuevamente.'
  }
}

export default function AlertPostSale({ open, onClose, post, print, workflow, saleId, clientId, summary }) {

  const { hasPermission: hasPermissionUpdateSale, isLoading: isLoadingUpdateSale } = usePermissionCheck('update_sale', () => { })
  // CCA-MOB-01: resolving delivery and payment right after creating the sale, without leaving
  // the post-sale modal. Administrator-only, and only when the sale has a server id.
  const { hasPermission: hasPermissionResolveDelivery } = usePermissionCheck('resolve_current_account', () => { })
  const blocking = useAppSelector(getBlockingAlert);
  const loading = useAppSelector(getLoading);
  const active = !['idle', 'settled'].includes(workflow.snapshot.phase);
  const [deliveryOpen, setDeliveryOpen] = useState(false)
  const [quickState, setQuickState] = useState('idle') // idle | saving | done | error
  const [quickError, setQuickError] = useState('')
  const quickOpRef = useRef(buildOperationId())
  const close = () => { workflow.cancel(); onClose(); };
  const finish = () => { workflow.cancel(); post(); };
  const finishDelivery = () => { setDeliveryOpen(false); finish(); };
  useEffect(() => {
    if (!open) {
      workflow.cancel();
      setDeliveryOpen(false);
      setQuickState('idle');
      setQuickError('');
      quickOpRef.current = buildOperationId();
    }
  }, [open]);
  const canRegisterDelivery = Boolean(saleId) && hasPermissionResolveDelivery;
  const canQuickResolve = canRegisterDelivery && Boolean(clientId) && quickState !== 'done';

  // Quick action: delivery + full payment in cash, one tap. Same operation identity across
  // retries, so a retry after an unknown acknowledgement replays instead of collecting twice.
  const quickResolve = async () => {
    if (quickState === 'saving' || !saleId || !clientId) return;
    setQuickState('saving');
    setQuickError('');
    try {
      await apiClient.post(`/currentAccount/${clientId}/payments`, {
        saleId: String(saleId),
        operationId: quickOpRef.current,
        amountCents: Math.round(Number(summary?.total ?? 0) * 100),
        method: 'Efectivo'
      });
      setQuickState('done');
    } catch (error) {
      const code = error?.response?.data?.error;
      if (code === 'VENTA_YA_ENTREGADA') {
        setQuickState('done');
        return;
      }
      setQuickState('error');
      setQuickError(error?.response ? quickErrorCopy(code) : 'No se pudo confirmar si se guardó. Revisá la conexión.');
    }
  };

  return (
    <>
      <ModalContainer
        openModal={open && !blocking && !loading.open}
        onClose={close}
        header={true}
        title='¿Que desea realizar?'
        height={'auto'}
      >
        <Text style={{ textAlign: 'center', fontSize: 18, fontWeight: '700' }} >La venta fue guardada</Text>

        {summary && (
          <View style={styles.summaryCard}>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Cliente</Text>
              <Text style={styles.summaryValue} numberOfLines={1}>{summary.cliente || 'Sin cliente'}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Productos</Text>
              <Text style={styles.summaryValue}>{summary.count ?? 0}</Text>
            </View>
            <View style={[styles.summaryRow, styles.summaryTotalRow]}>
              <Text style={styles.summaryLabel}>Total</Text>
              <Text style={styles.summaryTotalValue}>{money(summary.total)}</Text>
            </View>
          </View>
        )}

        <ThermalPrintPanel workflow={workflow} />

        {quickState === 'done' && (
          <Text style={styles.quickDone}>Entrega y pago registrados.</Text>
        )}
        {quickState === 'error' && quickError !== '' && (
          <Text style={styles.quickError}>{quickError}</Text>
        )}

        <View style={styles.actionsGrid}>
          {canRegisterDelivery && (
            <TouchableOpacity
              style={[styles.tile, styles.tilePrimary, quickState === 'done' && styles.tileDone]}
              onPress={quickResolve}
              disabled={quickState === 'saving' || quickState === 'done'}
            >
              <Icon name={quickState === 'done' ? 'check-circle' : 'truck'} size={20} color="#fff" />
              <Text style={styles.tileText}>
                {quickState === 'saving' ? 'Guardando…' : quickState === 'done' ? 'Entrega y pago registrados' : 'Registrar entrega y pago'}
              </Text>
            </TouchableOpacity>
          )}
          {canQuickResolve && (
            <TouchableOpacity
              style={[styles.tile, styles.tileSecondary]}
              onPress={() => setDeliveryOpen(true)}
              disabled={quickState === 'saving'}
            >
              <Icon name="edit-3" size={20} color="#2563eb" />
              <Text style={[styles.tileText, styles.tileTextDark]}>Elegir forma de pago</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity style={[styles.tile, styles.tilePrint]} onPress={print} disabled={active}>
            <Icon name="printer" size={20} color="#fff" />
            <Text style={styles.tileText}>Imprimir ticket</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.tile, styles.tileFinish]} onPress={finish}>
            <Icon name="check" size={20} color="#fff" />
            <Text style={styles.tileText}>Finalizar</Text>
          </TouchableOpacity>
        </View>
      </ModalContainer>

      <Modal
        visible={deliveryOpen}
        animationType="slide"
        onRequestClose={() => setDeliveryOpen(false)}
      >
        <View style={styles.deliveryModal}>
          <ScreenHeader title="Registrar entrega y pago" onBack={() => setDeliveryOpen(false)} />
          {saleId && <DeliveryForm saleId={saleId} onClose={finishDelivery} />}
        </View>
      </Modal>
    </>
  )
}

const styles = StyleSheet.create({

  summaryCard: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#e4e7eb',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: '#f9fafb',
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
    gap: 10,
  },
  summaryLabel: {
    fontSize: 14,
    color: '#6b7280',
  },
  summaryValue: {
    fontSize: 14,
    color: '#1f2933',
    fontWeight: '600',
    flexShrink: 1,
  },
  summaryTotalRow: {
    borderTopWidth: 1,
    borderTopColor: '#e4e7eb',
    marginTop: 4,
    paddingTop: 8,
  },
  summaryTotalValue: {
    fontSize: 16,
    color: '#067647',
    fontWeight: '700',
  },
  quickDone: {
    marginTop: 10,
    color: '#067647',
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  quickError: {
    marginTop: 10,
    color: '#b42318',
    fontSize: 13,
    textAlign: 'center',
  },
  actionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginTop: 10,
    rowGap: 8,
  },
  tile: {
    width: '48.5%',
    minHeight: 64,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 8,
    gap: 6,
  },
  tilePrimary: {
    backgroundColor: '#2563eb',
  },
  tileDone: {
    backgroundColor: '#067647',
  },
  tileSecondary: {
    backgroundColor: '#e8eefc',
    borderWidth: 1,
    borderColor: '#2563eb',
  },
  tilePrint: {
    backgroundColor: '#3b82f6',
  },
  tileFinish: {
    backgroundColor: '#38b36a',
  },
  tileText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  tileTextDark: {
    color: '#2563eb',
  },
  deliveryModal: {
    flex: 1,
    backgroundColor: '#f5f7fa',
  },
})
