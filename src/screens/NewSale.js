import { ActivityIndicator, FlatList, Modal, Pressable, SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useAppDispatch, useAppSelector } from '../redux/hook';
import { getUser } from '../redux/userSlice';
import { clearLoading, setLoading } from '../redux/loadingSlice';
import { io } from 'socket.io-client';
import { useInputValue } from '../hooks/useInputValue';
import FilterProduct from '../components/FilterProduct';
import apiClient from '../utils/client';
import MyBottomSheet from '../components/MyBottomSheet';
import SliderSale from '../components/SliderSale';
import CartSale from '../components/CartSale';
import ResumeBottomSheet from '../components/ResumeBottomSheet';
import { setAlert } from '../redux/alertSlice';
import useLocalStorage from '../hooks/useLocalStorage';
import useInternetStatus from '../hooks/useInternetStatus';
import { OfflineContext } from '../context.js/contextOffline';
import useFilteredArray from '../hooks/useFilteredArray';
import AddProduct from '../components/AddProduct';
import AlertPostSale from '../components/AlertPostSale';
import Constants from 'expo-constants';
import usePermissionCheck from '../hooks/usePermissionCheck';
import Icon from 'react-native-vector-icons/Feather';
import SelectClient from '../components/SelectClient';
import useProductListController from '../hooks/useProductListController';
import useThermalPrintWorkflow from '../hooks/useThermalPrintWorkflow';
import { writeCachedClients } from '../utils/offlineClients';
import { convertWhatsappOrderSession } from '../services/whatsappOrderApi';
import SearchField from '../components/form/SearchField';
import { colors, control, radius, spacing } from '../theme/tokens';

const DB_HOST = Constants.expoConfig?.extra?.DB_HOST;

const formatDate = (date) => {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0'); // Los meses van de 0 a 11
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
};


const renderItem = ({ item, navigation, addSelectProduct }) => {
  // Lógica de stock
  let stockLabel = '';
  let stockColor = '';
  if (item.stock === 0) {
    stockLabel = 'Sin Stock';
    stockColor = '#C7253E';
  } else if (item.stock > 0 && item.stock <= 5) {
    stockLabel = `Stock Bajo: ${item.stock}`;
    stockColor = '#FA9B50';
  } else {
    stockLabel = `Stock: ${item.stock}`;
    stockColor = '#4CAF50';
  }
  return (
    <Pressable style={styles.productCard} onPress={() => addSelectProduct(item)}>
      <View style={{ flex: 1 }}>
        <Text style={styles.productTitle}>{item.descripcion}</Text>
        <Text style={styles.productSubtitle}>{`${item.NameCategoria || ''}${item.NameCategoria && item.NameMarca ? ' - ' : ''}${item.NameMarca || ''}`}</Text>
        <View style={styles.productTagsRow}>
          <View style={[styles.productTag, { backgroundColor: stockColor + '22', borderColor: stockColor }]}>
            <Text style={{ color: stockColor, fontSize: 12 }}>{stockLabel}</Text>
          </View>
          <View style={[styles.productTag, { backgroundColor: '#f3f6fa', borderColor: '#2563eb' }]}>
            <Text style={{ color: '#2563eb', fontSize: 12 }}>{`ID: ${item.codigo || (item._id ? item._id.slice(-3) : '---')}`}</Text>
          </View>
          <View style={[styles.productTag, { backgroundColor: '#fff3cd', borderColor: '#ffc107' }]}>
            <Text style={{ color: '#ffc107', fontSize: 12 }}>{`Sabor: ${item.sabor || ('---')}`}</Text>
          </View>
        </View>
      </View>
      <View style={{ alignItems: 'flex-end', justifyContent: 'space-between', minWidth: 80 }}>
        <Text style={styles.productPrice}>{`$${Number(item.precioUnitario).toFixed(2)}`}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(56, 47, 47, 0.05)', borderRadius: 10, padding: 5, marginTop: 20 }}>
          <Icon name="chevron-right" size={20} color="#b0b0b0" />
        </View>
      </View>
    </Pressable>
  );
}

const HEADER_BLUE = '#2563eb';

export default function NewSale({ navigation, route }) {
  const workflow = useThermalPrintWorkflow(navigation);

  const user = useAppSelector(getUser)
  const { data: userStorage } = useLocalStorage([], 'user')
  const dispatch = useAppDispatch();
  const [activeCategorie, setActiveCategorie] = useState({ _id: null, descripcion: 'Todas' })
  const [activeBrand, setActiveBrand] = useState({ _id: null, descripcion: 'Todas' })
  const [activeProvider, setActiveProvider] = useState({ _id: null, descripcion: 'Todas' })
  const [openFilter, setOpenFilter] = useState(false)
  const [openBS, setOpenBS] = useState(false)
  const [lineaVenta, setLineaVenta] = useState([])
  const [total, setTotal] = useState(0)
  //const { data: saleStorage, saveData: setSaleStorage } = useLocalStorage([], 'saleStorage')
  const [selectProduct, setSelectProduct] = useState(undefined)
  const [openAddProduct, setOpenAddProduct] = useState(false)
  const [openAlertPost, setOpenAlertPost] = useState(false)
  const [printContext, setPrintContext] = useState(null)
  // Server id of the sale just created, so the post-sale modal can offer resolving its
  // delivery and payment right away (CCA-MOB-01). Null when the sale went to the offline queue.
  const [createdSaleId, setCreatedSaleId] = useState(null)
  // Sesión de importación de texto pegada, si esta venta vino de "Pegar pedido".
  const [importSessionId, setImportSessionId] = useState(null)
  const [pendingImport, setPendingImport] = useState(null)
  const postingSaleRef = useRef(false)
  const today = new Date()
  //const { data: offlineStorage, saveData: setOfflineStorage } = useLocalStorage(true, 'offlineStorage')
  const { createSale } = useContext(OfflineContext)
  const [idCliente, setIdCliente] = useState(null)

  const { hasPermission: hasPermissionCreateSale, isLoading: isLoadingCreateSale } = usePermissionCheck('create_sale', () => { })

  const cliente = useInputValue('', '')
  const search = useInputValue('', '')
  const porcentaje = useInputValue('0', 'number')

  const applyImportOrder = (importOrder) => {
    const items = Array.isArray(importOrder.items) ? importOrder.items : []
    setLineaVenta(items.map((item) => {
      const precioUnitario = Number(item.precioUnitario) || 0
      const cantidad = Number(item.cantidad) || 1
      return {
        _id: item.productoId,
        idProducto: item.productoId,
        descripcion: item.descripcion,
        precioUnitario,
        cantidad,
        total: Number((precioUnitario * cantidad).toFixed(2))
      }
    }))
    if (importOrder.clienteId) setIdCliente(importOrder.clienteId)
    if (importOrder.clienteNombre) cliente.setValue(importOrder.clienteNombre)
    setImportSessionId(importOrder.sessionId || null)
  }

  const cancelReplaceCart = () => {
    setPendingImport(null)
    navigation.setParams({ importOrder: undefined })
  }

  const confirmReplaceCart = () => {
    if (!pendingImport) return
    applyImportOrder(pendingImport)
    setPendingImport(null)
    navigation.setParams({ importOrder: undefined })
  }

  // Pedido importado desde texto pegado (pantalla ImportOrder): carga líneas y cliente al carrito.
  useEffect(() => {
    const importOrder = route?.params?.importOrder
    if (!importOrder) return
    if (lineaVenta.length > 0) {
      setPendingImport(importOrder)
      return
    }
    applyImportOrder(importOrder)
    navigation.setParams({ importOrder: undefined })
  }, [route?.params?.importOrder])

  const [offline, setOffline] = useState(false)
  const isConnected = useInternetStatus()
  const focusReadyRef = useRef(false)

  const { data: productLocalStorage } = useLocalStorage([], 'productStorage')
  const localProducts = useMemo(() => {
    if (Array.isArray(productLocalStorage)) {
      return productLocalStorage
    }

    if (Array.isArray(productLocalStorage?.product)) {
      return productLocalStorage.product
    }

    return []
  }, [productLocalStorage])

  const {
    state,
    applyQueryChanges,
    loadNextPage,
    refresh,
    consumeRealtime,
    incrementPendingRealtime,
  } = useProductListController({
    mode: 'server',
    limit: 15,
  })

  const filteredArray = useFilteredArray(localProducts, search.value);

  useEffect(() => {
    if (!isConnected) {
      setOffline(true)
      return
    }

    setOffline(false)
  }, [isConnected])

  // Cache the client list while online so SelectClient can still be used offline.
  useEffect(() => {
    if (offline) return
    let active = true
    const token = user?.token || userStorage?.token
    if (!token) return
    apiClient.post('/client/search', { input: '' }, { headers: { Authorization: `Bearer ${token}` } })
      .then((response) => {
        if (active && Array.isArray(response.data)) writeCachedClients(response.data)
      })
      .catch(() => {})
    return () => { active = false }
  }, [offline, user?.token, userStorage?.token])

  useEffect(() => {
    if (!offline) {
      applyQueryChanges({
        search: search.value,
        categoryId: activeCategorie?._id ?? null,
        brandId: activeBrand?._id ?? null,
        providerId: activeProvider?._id ?? null,
      }).catch((error) => {
        console.log('error new sale query', error)
        setOffline(true)
        dispatch(setAlert({
          message: `${error?.response?.data || 'No se pudo traer los productos, estas en modo offline'}`,
          type: 'error'
        }))
      })
    }
  }, [activeBrand?._id, activeCategorie?._id, activeProvider?._id, applyQueryChanges, dispatch, offline, search.value])

  useEffect(() => {
    const socket = io(DB_HOST)
    socket.on(`product`, () => {
      incrementPendingRealtime()
    })
    return () => {
      socket.disconnect();
    };
  }, [incrementPendingRealtime])

  const refreshProducts = useCallback(() => {
    if (offline) {
      return
    }

    refresh().catch((error) => {
      console.log('error refresh new sale products', error)
      dispatch(setAlert({
        message: `${error?.response?.data || 'No se pudo actualizar la lista de productos'}`,
        type: 'error'
      }))
    })
  }, [dispatch, offline, refresh])

  const applyPendingChanges = useCallback(() => {
    if (offline) {
      return
    }

    consumeRealtime().catch((error) => {
      console.log('error consume new sale realtime', error)
      dispatch(setAlert({
        message: `${error?.response?.data || 'No se pudo actualizar la lista con cambios pendientes'}`,
        type: 'error'
      }))
    })
  }, [consumeRealtime, dispatch, offline])

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      if (!focusReadyRef.current) {
        focusReadyRef.current = true
        return
      }

      refreshProducts()
    });

    return unsubscribe
  }, [navigation, refreshProducts]);

  useEffect(() => {
    const sumWithInitial = lineaVenta.reduce(
      (accumulator, currentValue) => {
        let suma = parseFloat(accumulator) + parseFloat(currentValue.total)
        if (parseFloat(porcentaje.value) > 0) {
          return (suma + (suma * (parseFloat(porcentaje.value) / 100)))
        }
        return suma
      },
      0,
    );
    setTotal(prevData => parseFloat(parseFloat(sumWithInitial).toFixed(2)))
  }, [lineaVenta, porcentaje])

  const addCart = (item, cantidad, totalLV, precioUnitario) => {
    setLineaVenta((prevData) => {
      const exist = prevData.find((elem) => elem._id === item._id)
      if (exist) {
        return prevData.map((elem) =>
          elem._id === item._id ? { ...item, cantidad: cantidad, total: totalLV, precioUnitario: precioUnitario } : elem
        )
      }
      return [...prevData, { ...item, cantidad: cantidad, total: totalLV, idProducto: item._id, precioUnitario: precioUnitario }]
    })
  }

  const addSelectProduct = (item) => {
    setSelectProduct(prevData => item)
    setOpenAddProduct(true)
  }

  // Instantánea de la venta creada: se usa como `provided` cuando no hay `_id` del servidor.
  // El clientOperationId viaja con la venta encolada, así un reintento resuelve contra la
  // misma operación en el servidor en lugar de crear otra (D45).
  const buildInMemorySale = (clientOperationId) => ({
    createdAt: new Date().toISOString(),
    itemsSale: lineaVenta,
    cliente: cliente.value,
    total: total,
    estado: 'Entregado',
    porcentaje: porcentaje.value,
    // El cliente vinculado viaja con la venta encolada: sin él la venta no puede entrar a una
    // cuenta corriente cuando se sincronice (D42).
    idCliente: idCliente ?? undefined,
    clientOperationId,
    ...(importSessionId ? { whatsappOrderSessionId: importSessionId } : {}),
  })

  const postOffline = async (clientOperationId) => {
    const saleData = buildInMemorySale(clientOperationId)
    await createSale(saleData)
    return saleData
  }

  const postSale = async () => {
    if (postingSaleRef.current) return
    if (lineaVenta.length === 0 || total <= 0) {
      dispatch(setAlert({
        message: `No se agregaron productos al carrito`,
        type: 'warning'
      }))
      return
    }
    if (cliente.value === '' && idCliente === null) {
      dispatch(setAlert({
        message: `No se ingreso ningun cliente`,
        type: 'warning'
      }))
      return
    }
    postingSaleRef.current = true
    dispatch(setLoading({
      message: `Guardando productos`
    }))
    // Una identidad estable por venta: si la respuesta se pierde y la venta se encola o se
    // reintenta, el servidor devuelve la misma venta en lugar de duplicarla (D45).
    const clientOperationId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
    try {
      const response = await apiClient.post('/sale', { itemsSale: lineaVenta, cliente: cliente.value, total: total, estado: 'Entregado', porcentaje: porcentaje.value, idCliente: idCliente, clientOperationId }, {
        headers: {
          Authorization: `Bearer ${user.token || userStorage.token}`
        }
      })
      const saleId = response?.data?._id
      if (importSessionId && saleId) {
        try {
          await convertWhatsappOrderSession(importSessionId, { saleId })
        } catch (markError) {
          console.log('no se pudo marcar la sesion de texto como convertida', markError?.message)
        }
        setImportSessionId(null)
      }
      setCreatedSaleId(saleId ?? null)
      setPrintContext(saleId ? { mode: 'online', saleId } : { mode: 'provided', provided: buildInMemorySale(clientOperationId) })
    } catch (e) {
      // Sin servidor: la venta queda en storage local y se imprime desde memoria.
      // Si vino de texto pegado, la sesión viaja en la venta encolada y se vincula al sincronizar.
      const offlineSale = await postOffline(clientOperationId)
      setImportSessionId(null)
      setCreatedSaleId(null)
      setPrintContext({ mode: 'provided', provided: offlineSale })
    } finally {
      postingSaleRef.current = false
      dispatch(clearLoading())
      setOpenAlertPost(true)
    }
  }

  const printCreatedSale = () => {
    if (!printContext) return
    return workflow.start(JSON.parse(JSON.stringify(printContext)))
  }

  useEffect(() => {
    const socket = io(DB_HOST)
    socket.on(`/sale`, (socket) => {
    })
    return () => {
      socket.disconnect();
    };
  }, [])

  const renderListEmpty = () => {
    if (offline) {
      return (
        <View style={styles.emptyState}>
          <Text style={styles.emptyStateText}>No hay productos guardados localmente</Text>
        </View>
      )
    }

    if (state.status === 'initial-loading') {
      return (
        <View style={styles.emptyState}>
          <ActivityIndicator size="small" color="#2563eb" />
          <Text style={styles.emptyStateText}>Cargando productos...</Text>
        </View>
      )
    }

    if (state.status === 'error') {
      return (
        <View style={styles.emptyState}>
          <Text style={styles.emptyStateText}>{state.error || 'No se pudo cargar la lista'}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={refreshProducts}>
            <Text style={styles.retryButtonText}>Reintentar</Text>
          </TouchableOpacity>
        </View>
      )
    }

    return (
      <View style={styles.emptyState}>
        <Text style={styles.emptyStateText}>No hay productos para la consulta actual</Text>
      </View>
    )
  }

  const renderListFooter = () => {
    if (offline || state.status !== 'paginating') {
      return <View style={{ height: 20 }} />
    }

    return (
      <View style={styles.footerLoader}>
        <ActivityIndicator size="small" color="#2563eb" />
      </View>
    )
  }

  if (isLoadingCreateSale || !hasPermissionCreateSale) {
    return null
  }

  return (
    <SafeAreaView style={styles.content}  >
      {/* Header - No modificar */}
      <View style={{ backgroundColor: '#2563eb', borderBottomLeftRadius: 18, borderBottomRightRadius: 18, paddingTop: 50, paddingBottom: 18, paddingHorizontal: 15, elevation: 4, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <TouchableOpacity onPress={() => navigation.goBack()} style={{ padding: 8, backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 10, marginRight: 10 }}>
              <Icon name="arrow-left" size={18} color="#fff" />
            </TouchableOpacity>
            <Text style={{ color: '#fff', fontSize: 18, fontWeight: 'bold' }}>Nueva Venta</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ backgroundColor: 'rgba(255, 255, 255, 0.18)', borderRadius: 16, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 2 }}>
              <View style={[styles.onlineDot, { backgroundColor: offline ? '#C7253E' : '#4CAF50' }]} />
              <Text style={{ color: '#fff', fontSize: 13, marginLeft: 4 }}>{offline ? 'Offline' : 'Online'}</Text>
            </View>
          </View>
        </View>
        <View style={styles.searchBarContainer}>
          <SearchField
            value={search.value}
            onChangeText={search.onChangeText}
            placeholder="Buscar productos, categorías, marcas..."
            accessibilityLabel="Buscar productos, categorías, marcas"
            style={styles.searchField}
          />
          <TouchableOpacity
            onPress={() => setOpenFilter(true)}
            style={styles.filterButton}
            accessibilityRole="button"
            accessibilityLabel="Filtrar productos"
          >
            <Icon name="filter" size={18} color={colors.inkMuted} />
          </TouchableOpacity>
        </View>
        <TouchableOpacity style={styles.pasteOrderButton} onPress={() => navigation.navigate('ImportOrder')}>
          <Icon name="clipboard" size={14} color="#fff" />
          <Text style={styles.pasteOrderButtonText}>Pegar pedido</Text>
        </TouchableOpacity>
      </View>

      {/* <Search placeholder={'Buscar producto'} searchInput={search} handleOpenFilter={() => { !offline && setOpenFilter(true) }} />
      <Text style={{ fontSize: 18, fontFamily: 'Cairo-Regular', color: `${offline ? '#C7253E' : '#799351'}`, paddingHorizontal: 15 }} >{offline ? 'Estas en modo sin conexion' : 'Estas en modo con conexion'}</Text> */}
      {
        !offline && state.pendingRealtimeCount > 0 && (
          <View style={styles.realtimeBanner}>
            <Text style={styles.realtimeBannerText}>
              Hay {state.pendingRealtimeCount} cambio{state.pendingRealtimeCount > 1 ? 's' : ''} pendiente{state.pendingRealtimeCount > 1 ? 's' : ''} en productos.
            </Text>
            <TouchableOpacity onPress={applyPendingChanges} style={styles.realtimeBannerButton}>
              <Text style={styles.realtimeBannerButtonText}>Actualizar</Text>
            </TouchableOpacity>
          </View>
        )
      }
      <FlatList
        style={{ height: '83%' }}
        data={offline ? filteredArray : state.items}
        renderItem={({ item }) => renderItem({ item, navigation, addSelectProduct })}
        keyExtractor={(item) => item._id}
        onEndReachedThreshold={0.5}
        onEndReached={offline ? undefined : loadNextPage}
        refreshing={!offline && state.status === 'refreshing'}
        onRefresh={refreshProducts}
        ListFooterComponent={renderListFooter}
        ListEmptyComponent={renderListEmpty}
      />
      <FilterProduct open={openFilter} onClose={() => setOpenFilter(false)} activeBrand={activeBrand._id} activeCategorie={activeCategorie._id} activeProvider={activeProvider._id}
        selectCategorie={(item) => setActiveCategorie(item)}
        selectBrand={(item) => setActiveBrand(item)}
        selectProvider={(item) => setActiveProvider(item)}
      />
      {
        selectProduct &&
        <AddProduct open={openAddProduct} onClose={() => setOpenAddProduct(false)} product={selectProduct} addCart={(item, cantidad, totalLV, precioUnitario) => addCart(item, cantidad, totalLV, precioUnitario)} />
      }
      {
        openAlertPost &&
        <AlertPostSale open={openAlertPost}
          onClose={() => { setOpenAlertPost(false); setOpenBS(false); navigation.replace('Sale'); }}
          post={() => { setOpenAlertPost(false); setOpenBS(false); navigation.replace('Sale'); }}
          print={printCreatedSale} workflow={workflow} saleId={createdSaleId} clientId={idCliente}
          summary={{
            cliente: cliente.value,
            count: lineaVenta.length,
            total
          }}
        />
      }
      <ResumeBottomSheet onPress={() => setOpenBS(true)} totalCart={total} longCart={lineaVenta.length} />
      <MyBottomSheet open={openBS} onClose={() => setOpenBS(false)} fullScreen={true} >
        <SliderSale itemSlide={[
          <SelectClient cliente={cliente} setIdCliente={setIdCliente} idCliente={idCliente} />,
          <CartSale cliente={cliente} lineaVenta={lineaVenta} total={total} porcentaje={porcentaje}
            onClick={(item) => setLineaVenta((prevData) => prevData.filter((elem) => elem._id !== item._id))}
            upQTY={(id) => setLineaVenta((prevData) => prevData.map((elem) => {
              return elem._id === id ? { ...elem, cantidad: elem.cantidad + 1, total: (elem.precioUnitario * (elem.cantidad + 1)).toFixed(2) } : elem
            }))}
            downQTY={(id) => setLineaVenta((prevData) => prevData.map((elem) => {
              if (elem._id === id) {
                if (elem.cantidad - 1 > 1) {
                  return { ...elem, cantidad: elem.cantidad - 1, total: (elem.precioUnitario * (elem.cantidad - 1)).toFixed(2) }
                }
                return { ...elem, cantidad: 1, total: elem.precioUnitario }
              }
              return elem
            }))}
            upQTY10={(id) => setLineaVenta((prevData) => prevData.map((elem) => {
              return elem._id === id ? { ...elem, cantidad: elem.cantidad + 10, total: (elem.precioUnitario * (elem.cantidad + 10)).toFixed(2) } : elem
            }))}
            downQTY10={(id) => setLineaVenta((prevData) => prevData.map((elem) => {
              if (elem._id === id) {
                if (elem.cantidad > 10) {
                  return { ...elem, cantidad: elem.cantidad - 10, total: (elem.precioUnitario * (elem.cantidad - 10)).toFixed(2) }
                }
                return elem
              }
              return elem
            }))}
          />
        ]} onCloseSheet={() => setOpenBS(false)} finishSale={postSale} />
      </MyBottomSheet>
      <Modal visible={Boolean(pendingImport)} transparent animationType="fade" onRequestClose={cancelReplaceCart}>
        <View style={styles.confirmBackdrop}>
          <View style={styles.confirmCard}>
            <Text style={styles.confirmTitle}>Reemplazar carrito</Text>
            <Text style={styles.confirmText}>
              El carrito ya tiene {lineaVenta.length} producto{lineaVenta.length !== 1 ? 's' : ''}. Si cargás este pedido pegado, se reemplazan los productos actuales y el cliente por los del pedido.
            </Text>
            <View style={styles.confirmActions}>
              <TouchableOpacity style={[styles.confirmButton, styles.confirmCancel]} onPress={cancelReplaceCart}>
                <Text style={styles.confirmCancelText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.confirmButton, styles.confirmAccept]} onPress={confirmReplaceCart}>
                <Text style={styles.confirmAcceptText}>Reemplazar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  item: {
    padding: 10,
    borderBottomWidth: 1,
    borderColor: '#ddd',
    flexDirection: 'row',
    justifyContent: 'space-between'
  },
  titleProduct: {
    fontSize: 18,
    fontFamily: 'Cairo-Bold',
    color: '#252525'
  },
  content: {
    position: 'relative',
    backgroundColor: '#Fff',
    height: '100%'
  },
  searchBarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.lg,
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  searchField: {
    flex: 1,
  },
  filterButton: {
    width: control.minHeight,
    height: control.minHeight,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  productCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 10,
    marginVertical: 4,
    paddingHorizontal: 16,
    paddingVertical: 10,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  productTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#252525',
  },
  productSubtitle: {
    fontSize: 13,
    color: '#7F8487',
    marginTop: 2,
    marginBottom: 2,
  },
  productTagsRow: {
    flexDirection: 'row',
    marginTop: 6,
    gap: 8,
  },
  productTag: {
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 2,
    marginRight: 8,
    borderWidth: 1,
  },
  productPrice: {
    fontSize: 20,
    color: '#2563eb',
    fontWeight: 'bold',
  },
  onlineDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  realtimeBanner: {
    backgroundColor: '#eff6ff',
    borderColor: '#bfdbfe',
    borderWidth: 1,
    borderRadius: 12,
    marginHorizontal: 12,
    marginTop: 12,
    marginBottom: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  realtimeBannerText: {
    color: '#1d4ed8',
    fontSize: 13,
    flex: 1,
  },
  realtimeBannerButton: {
    backgroundColor: '#2563eb',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  realtimeBannerButtonText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    paddingHorizontal: 24,
  },
  emptyStateText: {
    color: '#7F8487',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 8,
  },
  retryButton: {
    marginTop: 12,
    backgroundColor: '#2563eb',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  retryButtonText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  footerLoader: {
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pasteOrderButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 8,
  },
  pasteOrderButtonText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
    marginLeft: 6,
  },
  confirmBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.45)',
    justifyContent: 'center',
    padding: 24,
  },
  confirmCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 18,
  },
  confirmTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 8,
  },
  confirmText: {
    fontSize: 14,
    color: '#334155',
    lineHeight: 20,
  },
  confirmActions: {
    flexDirection: 'row',
    marginTop: 16,
  },
  confirmButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 11,
    borderRadius: 10,
  },
  confirmCancel: {
    backgroundColor: '#f1f5f9',
    marginRight: 8,
  },
  confirmCancelText: {
    color: '#334155',
    fontWeight: '700',
  },
  confirmAccept: {
    backgroundColor: '#2563eb',
  },
  confirmAcceptText: {
    color: '#fff',
    fontWeight: '700',
  },
});
