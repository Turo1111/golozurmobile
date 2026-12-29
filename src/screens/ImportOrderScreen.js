import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  FlatList,
  Modal,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native'
import Icon from 'react-native-vector-icons/Feather'
import { useAppDispatch } from '../redux/hook'
import { setAlert } from '../redux/alertSlice'
import { useInputValue } from '../hooks/useInputValue'
import SelectClient from '../components/SelectClient'
import {
  parseWhatsappOrderText,
  updateWhatsappOrderSession,
  searchProductsForOrder,
  getWhatsappAssortment
} from '../services/whatsappOrderApi'

const HEADER_BLUE = '#2563eb'

const STATUS_COLORS = {
  listo: { color: '#15803d', bg: '#f0fdf4', border: '#bbf7d0' },
  revisar: { color: '#b45309', bg: '#fffbeb', border: '#fde68a' },
  falta: { color: '#b91c1c', bg: '#fef2f2', border: '#fecaca' },
  ignorada: { color: '#6b7280', bg: '#f3f4f6', border: '#e5e7eb' }
}

const lineStatus = (line) => {
  if (line?.estado === 'etiqueta') return { key: 'ignorada', label: 'Ignorada (etiqueta o saludo)' }
  const hasQty = Number(line?.cantidad) > 0
  if (!line?.productoId) return { key: 'falta', label: hasQty ? 'Sin producto' : 'Sin producto ni cantidad' }
  if (line?.requiereConfirmacion) return { key: 'revisar', label: hasQty ? 'Revisar producto' : 'Revisar (cantidad asumida)' }
  if (line?.estado === 'surtido') return { key: 'listo', label: 'Surtido' }
  return { key: 'listo', label: line?.estado === 'alias' ? 'Atajo' : 'Listo' }
}

const formatPrice = (value) => {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return ''
  return `$${numeric.toFixed(2)}`
}

const parsePriceValue = (raw) => {
  const cleaned = String(raw ?? '').trim().replace(',', '.')
  if (cleaned === '') return null
  const numeric = Number(cleaned)
  return Number.isFinite(numeric) && numeric >= 0 ? numeric : NaN
}

const formatPriceInput = (value) => {
  if (value === null || value === undefined) return ''
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return ''
  return String(numeric)
}

export default function ImportOrderScreen({ navigation }) {
  const dispatch = useAppDispatch()
  const [step, setStep] = useState('paste')
  const [text, setText] = useState('')
  const [parsing, setParsing] = useState(false)
  const [session, setSession] = useState(null)
  const [lineas, setLineas] = useState([])
  const [savingIndex, setSavingIndex] = useState(null)
  const [qtyDraft, setQtyDraft] = useState({})
  const [precioDraft, setPrecioDraft] = useState({})
  const precioDraftRef = useRef({})
  const cliente = useInputValue('', '')
  const [idCliente, setIdCliente] = useState(null)
  const [showClientPicker, setShowClientPicker] = useState(false)
  const [picker, setPicker] = useState(null)
  const [surtido, setSurtido] = useState(null)

  const importables = useMemo(() => lineas.filter((line) => !line.eliminada && line.estado !== 'etiqueta'), [lineas])
  const pendientes = useMemo(
    () => importables.filter((line) => !line.productoId || !(Number(line.cantidad) > 0) || line.requiereConfirmacion),
    [importables]
  )
  const effectivePriceOf = (index, line, drafts = precioDraft) => {
    const raw = drafts[index]
    if (raw !== undefined) {
      const parsed = parsePriceValue(raw)
      if (parsed !== null && Number.isFinite(parsed)) return parsed
    }
    return Number(line?.precioUnitario) || 0
  }
  const totalEstimado = useMemo(
    () => lineas.reduce((sum, line, index) => {
      if (line.eliminada || line.estado === 'etiqueta') return sum
      return sum + effectivePriceOf(index, line) * (Number(line.cantidad) || 0)
    }, 0),
    [lineas, precioDraft]
  )
  const ignoradas = lineas.filter((line) => !line.eliminada && line.estado === 'etiqueta').length
  const cargaBloqueada = pendientes.length > 0 || importables.length === 0
  const surtidoTotal = useMemo(() => {
    if (!surtido?.productos) return 0
    return surtido.productos.reduce((sum, product) => {
      const raw = surtido.cantidades?.[product.productoId]
      const qty = Number(String(raw ?? '').replace(',', '.'))
      return sum + (Number.isFinite(qty) && qty > 0 ? qty : 0)
    }, 0)
  }, [surtido])

  useEffect(() => {
    if (!session?._id || !idCliente) return
    if (String(session.clienteId || '') === String(idCliente)) return
    updateWhatsappOrderSession(session._id, { clienteId: idCliente, clienteNombre: cliente.value })
      .then(({ data }) => { if (data?.session) setSession(data.session) })
      .catch(() => {})
  }, [session?._id, session?.clienteId, idCliente, cliente.value])

  useEffect(() => {
    if (!picker?.visible) return
    const query = (picker.query || '').trim()
    if (query.length < 2) return
    const timer = setTimeout(() => {
      searchProductsForOrder(query)
        .then(({ data }) => {
          const list = Array.isArray(data) ? data : []
          setPicker((prev) => {
            if (!prev?.visible || prev.query !== picker.query) return prev
            return {
              ...prev,
              loading: false,
              results: list.slice(0, 25).map((product) => ({
                id: product._id,
                descripcion: product.descripcion,
                precioUnitario: product.precioUnitario
              }))
            }
          })
        })
        .catch(() => setPicker((prev) => (prev ? { ...prev, loading: false } : prev)))
    }, 350)
    return () => clearTimeout(timer)
  }, [picker?.visible, picker?.query])

  const applySession = (data) => {
    if (data?.session) {
      setSession(data.session)
      setLineas(data.session.lineas || [])
    }
    return data
  }

  const setPrecioDraftValue = (index, rawValue) => {
    const next = { ...precioDraftRef.current, [index]: rawValue }
    precioDraftRef.current = next
    setPrecioDraft(next)
  }

  const clearPrecioDraftIndex = (index) => {
    if (precioDraftRef.current[index] === undefined) return
    const next = { ...precioDraftRef.current }
    delete next[index]
    precioDraftRef.current = next
    setPrecioDraft(next)
  }

  const clearAllPrecioDrafts = () => {
    precioDraftRef.current = {}
    setPrecioDraft({})
  }

  const analizar = async () => {
    if (!text.trim()) {
      dispatch(setAlert({ message: 'Pegá el texto del pedido', type: 'warning' }))
      return
    }
    if (!idCliente) {
      dispatch(setAlert({ message: 'Elegí el cliente antes de analizar el pedido', type: 'warning' }))
      return
    }
    setParsing(true)
    try {
      const payload = { text }
      if (idCliente) payload.clienteId = idCliente
      const { data } = await parseWhatsappOrderText(payload)
      applySession(data)
      setQtyDraft({})
      clearAllPrecioDrafts()
      setStep('review')
    } catch (error) {
      const message = error?.response?.data?.message || error?.response?.data || 'No se pudo analizar el pedido'
      dispatch(setAlert({ message: String(message), type: 'error' }))
    } finally {
      setParsing(false)
    }
  }

  const elegirProducto = async (index, productoId) => {
    const line = lineas[index]
    if (!line) return
    setPicker(null)
    const changedProduct = String(line.productoId || '') !== String(productoId || '')
    if (changedProduct) clearPrecioDraftIndex(index)
    setSavingIndex(index)
    try {
      const patch = { index, productoId, confirmado: true }
      if (!(Number(line.cantidad) > 0)) patch.cantidad = 1
      const { data } = await updateWhatsappOrderSession(session._id, { lineas: [patch] })
      applySession(data)
      const learning = (data?.learnings || []).find((entry) => entry.index === index)
      if (learning && learning.learned === false && learning.reason === 'CONFLICT') {
        dispatch(setAlert({ message: 'Ese atajo ya apunta a otro producto', type: 'warning' }))
      }
    } catch (error) {
      dispatch(setAlert({ message: 'No se pudo guardar la línea. Intentá de nuevo.', type: 'error' }))
    } finally {
      setSavingIndex(null)
    }
  }

  const aceptarLinea = (index) => {
    const line = lineas[index]
    if (!line || !line.productoId || !line.requiereConfirmacion) return
    elegirProducto(index, line.productoId)
  }

  const borrarLinea = async (index) => {
    const line = lineas[index]
    if (!line) return
    setSavingIndex(index)
    try {
      const { data } = await updateWhatsappOrderSession(session._id, { lineas: [{ index, eliminada: true }] })
      applySession(data)
      clearPrecioDraftIndex(index)
      setQtyDraft((prev) => {
        if (prev[index] === undefined) return prev
        const next = { ...prev }
        delete next[index]
        return next
      })
    } catch (error) {
      dispatch(setAlert({ message: 'No se pudo borrar la línea. Intentá de nuevo.', type: 'error' }))
    } finally {
      setSavingIndex(null)
    }
  }

  const confirmarCantidad = async (index) => {
    const rawValue = qtyDraft[index]
    if (rawValue === undefined) return
    const line = lineas[index]
    const parsed = Number(String(rawValue).replace(',', '.'))
    setQtyDraft((prev) => {
      const next = { ...prev }
      delete next[index]
      return next
    })
    if (!line || !Number.isFinite(parsed) || parsed <= 0) {
      dispatch(setAlert({ message: 'Cantidad inválida', type: 'error' }))
      return
    }
    if (Number(line.cantidad) === parsed && !(line.requiereConfirmacion && line.productoId)) return
    setSavingIndex(index)
    try {
      const patch = { index, cantidad: parsed }
      if (line.requiereConfirmacion && line.productoId) {
        patch.productoId = line.productoId
        patch.confirmado = true
      }
      const { data } = await updateWhatsappOrderSession(session._id, { lineas: [patch] })
      applySession(data)
    } catch (error) {
      dispatch(setAlert({ message: 'No se pudo guardar la cantidad. Intentá de nuevo.', type: 'error' }))
    } finally {
      setSavingIndex(null)
    }
  }

  const confirmarPrecio = async (index) => {
    const rawValue = precioDraftRef.current[index]
    if (rawValue === undefined) return
    const line = lineas[index]
    if (!line) {
      clearPrecioDraftIndex(index)
      return
    }
    if (String(rawValue).trim() === '') {
      clearPrecioDraftIndex(index)
      return
    }
    const parsed = parsePriceValue(rawValue)
    if (!Number.isFinite(parsed) || parsed < 0) {
      dispatch(setAlert({ message: 'Precio inválido', type: 'error' }))
      clearPrecioDraftIndex(index)
      return
    }
    if (Number(line.precioUnitario) === parsed) {
      clearPrecioDraftIndex(index)
      return
    }
    setSavingIndex(index)
    try {
      const { data } = await updateWhatsappOrderSession(session._id, { lineas: [{ index, precioUnitario: parsed }] })
      applySession(data)
      clearPrecioDraftIndex(index)
    } catch (error) {
      dispatch(setAlert({ message: 'No se pudo guardar el precio. Intentá de nuevo.', type: 'error' }))
      clearPrecioDraftIndex(index)
    } finally {
      setSavingIndex(null)
    }
  }

  const abrirPicker = (index) => {
    const line = lineas[index]
    const candidatos = (line?.candidatos || []).map((candidate) => ({
      id: candidate.productoId,
      descripcion: candidate.descripcion,
      precioUnitario: candidate.precioUnitario
    }))
    setPicker({ visible: true, index, query: '', loading: false, results: candidatos })
  }

  const cerrarSurtido = () => setSurtido(null)

  const abrirSurtido = async (index) => {
    const line = lineas[index]
    if (!line) return
    setSurtido({ visible: true, index, loading: true, productos: [], cantidades: {} })
    try {
      const { data } = await getWhatsappAssortment(session._id, index)
      const productos = Array.isArray(data?.productos) ? data.productos : []
      if (productos.length === 0) {
        setSurtido(null)
        dispatch(setAlert({ message: 'No hay variedades para surtir esta línea', type: 'warning' }))
        return
      }
      setSurtido({ visible: true, index, loading: false, productos, cantidades: {} })
    } catch (error) {
      setSurtido(null)
      dispatch(setAlert({ message: 'No se pudieron cargar las variedades para surtir', type: 'error' }))
    }
  }

  const setSurtidoCantidad = (productoId, value) => {
    setSurtido((prev) => (prev
      ? { ...prev, cantidades: { ...prev.cantidades, [productoId]: value.replace(/[^0-9.,]/g, '') } }
      : prev))
  }

  const aplicarSurtido = async () => {
    if (!surtido?.visible || surtido.loading) return
    const reemplazos = (surtido.productos || [])
      .map((product) => {
        const raw = surtido.cantidades?.[product.productoId]
        const cantidad = Number(String(raw ?? '').replace(',', '.'))
        return { productoId: product.productoId, cantidad: Number.isFinite(cantidad) ? cantidad : 0 }
      })
      .filter((item) => item.cantidad > 0)
    if (reemplazos.length === 0) {
      dispatch(setAlert({ message: 'Ingresá al menos una cantidad para surtir', type: 'warning' }))
      return
    }
    const index = surtido.index
    setSavingIndex(index)
    try {
      const { data } = await updateWhatsappOrderSession(session._id, { lineas: [{ index, reemplazos }] })
      applySession(data)
      setSurtido(null)
      clearAllPrecioDrafts()
      setQtyDraft((prev) => {
        if (prev[index] === undefined) return prev
        const next = { ...prev }
        delete next[index]
        return next
      })
    } catch (error) {
      dispatch(setAlert({ message: 'No se pudo aplicar el surtido. Intentá de nuevo.', type: 'error' }))
    } finally {
      setSavingIndex(null)
    }
  }

  const cargarAlCarrito = () => {
    if (importables.length === 0) {
      dispatch(setAlert({ message: 'No hay líneas de producto para importar', type: 'warning' }))
      return
    }
    if (pendientes.length > 0) {
      dispatch(setAlert({
        message: `Faltan revisar ${pendientes.length} línea${pendientes.length > 1 ? 's' : ''} antes de cargar al carrito`,
        type: 'warning'
      }))
      return
    }
    const drafts = precioDraftRef.current
    for (const raw of Object.values(drafts)) {
      if (raw === undefined) continue
      const parsed = parsePriceValue(raw)
      if (String(raw).trim() !== '' && (!Number.isFinite(parsed) || parsed < 0)) {
        dispatch(setAlert({ message: 'Hay un precio inválido. Corregilo antes de cargar al carrito.', type: 'warning' }))
        return
      }
    }
    const items = lineas.reduce((acc, line, index) => {
      if (line.eliminada || line.estado === 'etiqueta') return acc
      acc.push({
        productoId: line.productoId,
        descripcion: line.descripcion,
        precioUnitario: effectivePriceOf(index, line, drafts),
        cantidad: Number(line.cantidad)
      })
      return acc
    }, [])
    navigation.navigate('NewSale', {
      importOrder: {
        sessionId: session._id,
        clienteId: idCliente,
        clienteNombre: cliente.value,
        items
      }
    })
  }

  const volver = () => {
    if (step === 'review') {
      setStep('paste')
      return
    }
    navigation.goBack()
  }

  const renderLine = ({ item, index }) => {
    if (item.eliminada) return null
    const status = lineStatus(item)
    const colors = STATUS_COLORS[status.key]
    const ignored = status.key === 'ignorada'
    const qtyValue = qtyDraft[index] !== undefined ? qtyDraft[index] : (item.cantidad !== null && item.cantidad !== undefined ? String(item.cantidad) : '')
    const priceValue = precioDraft[index] !== undefined ? precioDraft[index] : formatPriceInput(item.precioUnitario)
    const saving = savingIndex === index
    return (
      <View style={[styles.card, { backgroundColor: colors.bg, borderColor: colors.border }]}>
        <View style={styles.cardHeader}>
          <View style={[styles.statusPill, { backgroundColor: colors.color }]}>
            <Text style={styles.statusPillText}>{status.label}</Text>
          </View>
          {saving && <ActivityIndicator size="small" color={colors.color} />}
        </View>
        <Text style={styles.originalText}>{item.original}</Text>
        {ignored ? (
          <Text style={styles.ignoredNote}>No se importa: no tiene cantidad de producto.</Text>
        ) : (
          <>
            <TouchableOpacity style={styles.productRow} onPress={() => abrirPicker(index)} disabled={saving}>
              <Icon name={item.productoId ? 'check-square' : 'plus-square'} size={16} color={colors.color} />
              <Text style={[styles.productText, !item.productoId && styles.productMissing]}>
                {item.descripcion || 'Elegir producto'}
              </Text>
            </TouchableOpacity>
            <View style={styles.qtyRow}>
              <Text style={styles.qtyLabel}>Cantidad</Text>
              <TextInput
                style={styles.qtyInput}
                keyboardType="numeric"
                value={qtyValue}
                onChangeText={(value) => setQtyDraft((prev) => ({ ...prev, [index]: value.replace(/[^0-9.,]/g, '') }))}
                onEndEditing={() => confirmarCantidad(index)}
                editable={!saving}
              />
              {item.unidad ? (
                <Text style={styles.unitText}>
                  {item.unidad}{item.unidadRequiereConfirmacion ? ' (confirmar)' : ''}
                </Text>
              ) : null}
              {item.presentacion ? <Text style={styles.presText}>{item.presentacion}</Text> : null}
            </View>
            {item.productoId ? (
              <View style={styles.priceRow}>
                <Text style={styles.qtyLabel}>Precio</Text>
                <View style={styles.priceInputWrap}>
                  <Text style={styles.priceCurrency}>$</Text>
                  <TextInput
                    style={styles.priceInput}
                    keyboardType="decimal-pad"
                    value={priceValue}
                    placeholder="0"
                    placeholderTextColor="#64748b"
                    onChangeText={(value) => setPrecioDraftValue(index, value.replace(/[^0-9.,]/g, ''))}
                    onEndEditing={() => confirmarPrecio(index)}
                    editable={!saving}
                  />
                </View>
                <Text style={styles.priceUnitText}>por unidad</Text>
              </View>
            ) : null}
            <View style={styles.actionsRow}>
              <TouchableOpacity
                style={[styles.actionButton, styles.actionAccept, (!item.productoId || !item.requiereConfirmacion || saving) && styles.actionButtonDisabled]}
                onPress={() => aceptarLinea(index)}
                disabled={saving || !item.productoId || !item.requiereConfirmacion}
              >
                <Icon name="check" size={14} color="#fff" />
                <Text style={styles.actionButtonText}>Aceptar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionButton, styles.actionDelete, saving && styles.actionButtonDisabled]}
                onPress={() => borrarLinea(index)}
                disabled={saving}
              >
                <Icon name="trash-2" size={14} color="#fff" />
                <Text style={styles.actionButtonText}>Borrar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionButton, styles.actionOptions, saving && styles.actionButtonDisabled]}
                onPress={() => abrirPicker(index)}
                disabled={saving}
              >
                <Icon name="more-horizontal" size={14} color="#fff" />
                <Text style={styles.actionButtonText}>Opciones</Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              style={[styles.surtirButton, saving && styles.actionButtonDisabled]}
              onPress={() => abrirSurtido(index)}
              disabled={saving}
            >
              <Icon name="shuffle" size={14} color={HEADER_BLUE} />
              <Text style={styles.surtirButtonText}>Surtir</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    )
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={volver} style={styles.backButton}>
          <Icon name="arrow-left" size={18} color="#fff" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Importar pedido</Text>
          <Text style={styles.headerSubtitle}>{step === 'paste' ? 'Pegá el mensaje de un solo cliente' : 'Revisá antes de cargar al carrito'}</Text>
        </View>
      </View>

      <View style={styles.content}>
        <TouchableOpacity style={styles.clientBox} onPress={() => setShowClientPicker(true)}>
          <Icon name="user" size={16} color="#2563eb" />
          <Text style={[styles.clientText, !cliente.value && styles.clientPlaceholder]} numberOfLines={1}>
            {cliente.value || 'Elegir cliente (obligatorio para analizar)'}
          </Text>
          <Icon name="chevron-right" size={16} color="#64748b" />
        </TouchableOpacity>

        {step === 'paste' && (
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ flexGrow: 1 }}
            keyboardShouldPersistTaps="handled"
          >
            <TextInput
              style={[styles.textArea, { flexGrow: 1, minHeight: 140 }]}
              multiline
              textAlignVertical="top"
              placeholder={'Pegá acá el texto del pedido, por ejemplo:\n5 mani con chocolate\n2 budines\n1 caja de jugo rinde 2'}
              placeholderTextColor="#94a3b8"
              value={text}
              onChangeText={setText}
              editable={!parsing}
            />
            <TouchableOpacity style={styles.primaryButton} onPress={analizar} disabled={parsing}>
              {parsing
                ? <ActivityIndicator size="small" color="#fff" />
                : <Icon name="search" size={16} color="#fff" style={{ marginRight: 8 }} />}
              <Text style={styles.primaryButtonText}>{parsing ? 'Analizando...' : 'Analizar'}</Text>
            </TouchableOpacity>
          </ScrollView>
        )}

        {step === 'review' && (
          <View style={{ flex: 1 }}>
            <Text style={styles.summaryText}>
              {importables.length} producto{importables.length !== 1 ? 's' : ''} · {pendientes.length} por revisar{ignoradas > 0 ? ` · ${ignoradas} ignorada${ignoradas !== 1 ? 's' : ''}` : ''} · Total estimado {formatPrice(totalEstimado)}
            </Text>
            <ScrollView
              style={{ flex: 1, minHeight: 90 }}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 12 }}
            >
              {lineas.map((item, index) => (
                <React.Fragment key={`line-${index}`}>{renderLine({ item, index })}</React.Fragment>
              ))}
            </ScrollView>
            <View>
              <TouchableOpacity
                style={[styles.primaryButton, cargaBloqueada && styles.primaryButtonDisabled]}
                onPress={cargarAlCarrito}
                disabled={cargaBloqueada}
                accessibilityState={{ disabled: cargaBloqueada }}
              >
                <Icon name="shopping-cart" size={16} color="#fff" style={{ marginRight: 8 }} />
                <Text style={styles.primaryButtonText}>Cargar al carrito</Text>
              </TouchableOpacity>
              {pendientes.length > 0 ? (
                <Text style={styles.pendingNote}>
                  Resolvé {pendientes.length} conflicto{pendientes.length > 1 ? 's' : ''} pendiente{pendientes.length > 1 ? 's' : ''} para habilitar la carga al carrito.
                </Text>
              ) : null}
              <TouchableOpacity style={styles.linkButton} onPress={() => setStep('paste')}>
                <Text style={styles.linkButtonText}>Volver a pegar texto</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>

      <Modal visible={showClientPicker} animationType="slide" onRequestClose={() => setShowClientPicker(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Elegir cliente</Text>
            <TouchableOpacity onPress={() => setShowClientPicker(false)} style={styles.modalClose}>
              <Icon name="x" size={20} color="#0f172a" />
            </TouchableOpacity>
          </View>
          <View style={{ flex: 1, paddingHorizontal: 15, paddingTop: 10 }}>
            <SelectClient
              cliente={cliente}
              setIdCliente={(id) => { setIdCliente(id); setShowClientPicker(false) }}
              idCliente={idCliente}
              hideTitle
            />
          </View>
        </SafeAreaView>
      </Modal>

      <Modal visible={Boolean(picker?.visible)} animationType="slide" onRequestClose={() => setPicker(null)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle} numberOfLines={1}>Elegir producto</Text>
            <TouchableOpacity onPress={() => setPicker(null)} style={styles.modalClose}>
              <Icon name="x" size={20} color="#0f172a" />
            </TouchableOpacity>
          </View>
          <View style={styles.searchRow}>
            <Icon name="search" size={16} color="#64748b" />
            <TextInput
              style={styles.searchInput}
              placeholder="Buscar producto en el catálogo..."
              placeholderTextColor="#94a3b8"
              value={picker?.query || ''}
              onChangeText={(value) => setPicker((prev) => (prev ? { ...prev, query: value, loading: value.trim().length >= 2, results: value.trim().length >= 2 ? prev.results : prev.results } : prev))}
              autoFocus
            />
            {picker?.loading ? <ActivityIndicator size="small" color="#2563eb" /> : null}
          </View>
          <FlatList
            data={picker?.results || []}
            keyExtractor={(item, index) => `${item.id || 'prod'}-${index}`}
            renderItem={({ item }) => (
              <TouchableOpacity style={styles.productOption} onPress={() => elegirProducto(picker.index, item.id)}>
                <Text style={styles.productOptionText}>{item.descripcion}</Text>
                <Text style={styles.productOptionPrice}>{formatPrice(item.precioUnitario)}</Text>
              </TouchableOpacity>
            )}
            ListEmptyComponent={<Text style={styles.emptyResults}>{picker?.loading ? 'Buscando...' : 'Sin resultados'}</Text>}
            keyboardShouldPersistTaps="handled"
          />
        </SafeAreaView>
      </Modal>

      <Modal visible={Boolean(surtido?.visible)} animationType="slide" onRequestClose={cerrarSurtido}>
        <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
          <View style={styles.modalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.surtidoModalTitle}>Surtir pedido</Text>
              {surtido && lineas[surtido.index] ? (
                <Text style={styles.modalSubtitle} numberOfLines={1}>
                  {lineas[surtido.index].descripcion || lineas[surtido.index].original}
                  {lineas[surtido.index].cantidad ? ` · Cantidad pedida: ${lineas[surtido.index].cantidad}` : ''}
                </Text>
              ) : null}
            </View>
            <TouchableOpacity onPress={cerrarSurtido} style={styles.modalClose}>
              <Icon name="x" size={20} color="#0f172a" />
            </TouchableOpacity>
          </View>

          {surtido?.loading ? (
            <View style={styles.surtidoLoading}>
              <ActivityIndicator color={HEADER_BLUE} />
            </View>
          ) : (
            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={{ flexGrow: 1 }}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.surtidoHint}>Elegí cuántas unidades de cada variedad querés surtir.</Text>
              {(surtido?.productos || []).map((item) => (
                <View key={String(item.productoId)} style={styles.surtidoRow}>
                  <View style={{ flex: 1, marginRight: 10 }}>
                    <Text style={styles.surtidoProductText}>{item.descripcion}</Text>
                    <Text style={styles.surtidoProductPrice}>{formatPrice(item.precioUnitario)}</Text>
                  </View>
                  <TextInput
                    style={styles.surtidoQtyInput}
                    keyboardType="numeric"
                    placeholder="0"
                    placeholderTextColor="#94a3b8"
                    value={surtido?.cantidades?.[item.productoId] ?? ''}
                    onChangeText={(value) => setSurtidoCantidad(item.productoId, value)}
                    editable={savingIndex === null}
                  />
                </View>
              ))}
              <View style={styles.surtidoFooter}>
                <Text style={styles.surtidoTotalText}>Total surtido: {surtidoTotal}</Text>
                <TouchableOpacity
                  style={[styles.primaryButton, (surtidoTotal <= 0 || savingIndex !== null) && styles.actionButtonDisabled]}
                  onPress={aplicarSurtido}
                  disabled={surtidoTotal <= 0 || savingIndex !== null}
                >
                  {savingIndex !== null
                    ? <ActivityIndicator size="small" color="#fff" />
                    : <Icon name="check" size={16} color="#fff" style={{ marginRight: 8 }} />}
                  <Text style={styles.primaryButtonText}>Aplicar surtido</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          )}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f6f8fa' },
  header: {
    backgroundColor: HEADER_BLUE,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
    paddingTop: 44,
    paddingBottom: 16,
    paddingHorizontal: 15,
    flexDirection: 'row',
    alignItems: 'center'
  },
  backButton: { padding: 8, backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 10, marginRight: 10 },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  headerSubtitle: { color: '#dbeafe', fontSize: 12, marginTop: 2 },
  content: { flex: 1, padding: 15 },
  clientBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10
  },
  clientText: { flex: 1, marginLeft: 8, fontSize: 14, color: '#0f172a' },
  clientPlaceholder: { color: '#94a3b8' },
  textArea: {
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 12,
    fontSize: 15,
    color: '#0f172a',
    marginBottom: 10
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: HEADER_BLUE,
    borderRadius: 12,
    paddingVertical: 13,
    marginTop: 4
  },
  primaryButtonDisabled: { backgroundColor: '#94a3b8', opacity: 0.65 },
  primaryButtonText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
  pendingNote: { fontSize: 12, color: '#b45309', textAlign: 'center', marginTop: 6 },
  linkButton: { alignItems: 'center', paddingVertical: 10 },
  linkButtonText: { color: HEADER_BLUE, fontSize: 13, fontWeight: '600' },
  summaryText: { fontSize: 12, color: '#475569', marginBottom: 8 },
  card: { borderWidth: 1, borderRadius: 12, padding: 10, marginBottom: 8 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  statusPill: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  statusPillText: { color: '#fff', fontSize: 11, fontWeight: 'bold' },
  originalText: { fontSize: 12, color: '#64748b', marginBottom: 4 },
  ignoredNote: { fontSize: 12, color: '#6b7280', fontStyle: 'italic' },
  productRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
  productText: { flex: 1, fontSize: 14, fontWeight: '600', color: '#0f172a', marginLeft: 6 },
  productMissing: { color: '#b91c1c' },
  qtyRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6 },
  qtyLabel: { fontSize: 12, color: '#475569', marginRight: 8, width: 56 },
  priceRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6 },
  priceInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    backgroundColor: '#fff',
    paddingHorizontal: 8,
    minHeight: 38
  },
  priceCurrency: { fontSize: 14, color: '#475569' },
  priceInput: { minWidth: 70, paddingVertical: 6, fontSize: 14, color: '#0f172a' },
  priceUnitText: { marginLeft: 8, fontSize: 12, color: '#475569' },
  qtyInput: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    backgroundColor: '#fff',
    width: 70,
    paddingHorizontal: 8,
    paddingVertical: 4,
    fontSize: 14,
    color: '#0f172a'
  },
  unitText: { marginLeft: 8, fontSize: 12, color: '#334155' },
  presText: { marginLeft: 8, fontSize: 12, color: '#475569' },
  actionsRow: { flexDirection: 'row', marginTop: 8, gap: 6 },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 4
  },
  actionAccept: { backgroundColor: '#15803d' },
  actionDelete: { backgroundColor: '#b91c1c' },
  actionOptions: { backgroundColor: '#475569' },
  actionButtonDisabled: { opacity: 0.4 },
  actionButtonText: { color: '#fff', fontSize: 12, fontWeight: '700', marginLeft: 4 },
  surtirButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: HEADER_BLUE,
    borderRadius: 8,
    paddingVertical: 8,
    marginTop: 6,
    backgroundColor: '#eff6ff'
  },
  surtirButtonText: { color: HEADER_BLUE, fontSize: 12, fontWeight: '700', marginLeft: 6 },
  modalSubtitle: { fontSize: 12, color: '#64748b', marginTop: 2 },
  surtidoLoading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  surtidoHint: { fontSize: 12, color: '#475569', paddingHorizontal: 15, paddingTop: 12, paddingBottom: 6 },
  surtidoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9'
  },
  surtidoProductText: { fontSize: 14, fontWeight: '600', color: '#0f172a' },
  surtidoProductPrice: { fontSize: 12, color: '#334155', marginTop: 2 },
  surtidoQtyInput: {
    width: 70,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 15,
    color: '#0f172a',
    textAlign: 'center'
  },
  surtidoFooter: { marginTop: 'auto', borderTopWidth: 1, borderTopColor: '#e2e8f0', padding: 15, backgroundColor: '#f8fafc' },
  surtidoTotalText: { fontSize: 14, fontWeight: '700', color: '#0f172a', marginBottom: 8 },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 15,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0'
  },
  modalTitle: { fontSize: 17, fontWeight: 'bold', color: '#0f172a', flex: 1 },
  surtidoModalTitle: { fontSize: 17, fontWeight: 'bold', color: '#0f172a' },
  modalClose: { padding: 6 },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    margin: 12,
    paddingHorizontal: 10,
    backgroundColor: '#fff'
  },
  searchInput: { flex: 1, height: 40, fontSize: 14, color: '#0f172a', marginLeft: 6 },
  productOption: {
    paddingHorizontal: 15,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  productOptionText: { flex: 1, fontSize: 14, color: '#0f172a', marginRight: 10 },
  productOptionPrice: { fontSize: 13, color: '#334155', fontWeight: '600' },
  emptyResults: { textAlign: 'center', color: '#64748b', padding: 18 }
})
