import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View, TouchableOpacity } from 'react-native'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { clearUser } from '../redux/userSlice';
import { useAppDispatch } from '../redux/hook';
import { useInputValue } from '../hooks/useInputValue'
import SearchField from '../components/form/SearchField'
import { io } from 'socket.io-client';
import UpdatePrice from '../components/UpdatePrice';
import FilterProduct from '../components/FilterProduct';
import useLocalStorage from '../hooks/useLocalStorage';
import useInternetStatus from '../hooks/useInternetStatus';
import useFilteredArray from '../hooks/useFilteredArray';
import PrintProduct from '../components/PrintProduct';
import { setAlert } from '../redux/alertSlice';
import usePermissionCheck from '../hooks/usePermissionCheck';
import Icon from 'react-native-vector-icons/Feather';
import Constants from 'expo-constants';
import useProductListController from '../hooks/useProductListController';

const DB_HOST = Constants.expoConfig?.extra?.DB_HOST;

const renderItem = ({ item, navigation, offline }) => {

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
    <Pressable style={styles.productCard} onPress={() => {
      if (offline) return;
      navigation.navigate('DetailsProduct', {
        id: item._id,
        name: item.descripcion,
      });
    }}>
      <View style={{ flex: 1 }}>
        <Text style={styles.productTitle}>{item.descripcion}</Text>
        <Text style={styles.productSubtitle}>{`${item.NameCategoria || ''}${item.NameCategoria && item.NameMarca ? ' - ' : ''}${item.NameMarca || ''}`}</Text>
        <View style={styles.productTagsRow}>
          <View style={[styles.productTag, { backgroundColor: stockColor + '22', borderColor: stockColor }]}>
            {/* <Text style={{ color: stockColor, fontSize: 12 }}>{stockLabel}</Text> */}
            <Text style={{ color: stockColor, fontSize: 12 }}>Stock: Sin definir</Text>
          </View>
          {/* <View style={[styles.productTag, { backgroundColor: '#f3f6fa', borderColor: '#2563eb' }]}>
            <Text style={{ color: '#2563eb', fontSize: 12 }}>{`ID: ${item.codigo || (item._id ? item._id.slice(-3) : '---')}`}</Text>
          </View> */}
          <View style={[styles.productTag, { backgroundColor: '#fff3cd', borderColor: '#ffc107' }]}>
            <Text style={{ color: '#ffc107', fontSize: 12 }}>{`Sabor: ${item.sabor || ('Sin definir')}`}</Text>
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

export default function Product({ navigation }) {

  const { clearData } = useLocalStorage([], 'user')
  const dispatch = useAppDispatch();
  const [openUpdate, setOpenUpdate] = useState(false)
  const [activeCategorie, setActiveCategorie] = useState({ _id: null, descripcion: 'Todas' })
  const [activeBrand, setActiveBrand] = useState({ _id: null, descripcion: 'Todas' })
  const [activeProvider, setActiveProvider] = useState({ _id: null, descripcion: 'Todas' })
  const [openFilter, setOpenFilter] = useState(false)
  const isConnected = useInternetStatus();
  const { data: productLocalStorage } = useLocalStorage([], 'productStorage')
  const [openPrint, setOpenPrint] = useState(false)
  const focusReadyRef = useRef(false)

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

  const { hasPermission: hasPermissionCreateProduct } = usePermissionCheck('create_product', () => { })
  const { hasPermission: hasPermissionUpdateProduct } = usePermissionCheck('update_product', () => { })
  const { hasPermission: hasPermissionReadProduct, isLoading: isLoadingReadProduct } = usePermissionCheck('read_product', () => { })

  //const { data: offlineStorage, saveData: setOfflineStorage } = useLocalStorage(true, 'offlineStorage')

  const search = useInputValue('', '')

  const localProducts = useMemo(() => {
    if (Array.isArray(productLocalStorage)) {
      return productLocalStorage
    }

    if (Array.isArray(productLocalStorage?.product)) {
      return productLocalStorage.product
    }

    return []
  }, [productLocalStorage])

  const filteredArray = useFilteredArray(localProducts, search.value);

  /* const { offline } = useContext(OfflineContext) */

  const [offline, setOffline] = useState(false)

  const logOut = async () => {
    try {
      await clearData();
      await dispatch(clearUser());
    } catch (error) {
      console.error(error);
    }
    navigation.navigate('Login');
  };

  useEffect(() => {
    if (!isConnected) {
      setOffline(true)
      return
    }

    setOffline(false)
  }, [isConnected])

  useEffect(() => {
    if (!offline) {
      applyQueryChanges({
        search: search.value,
        categoryId: activeCategorie?._id ?? null,
        brandId: activeBrand?._id ?? null,
        providerId: activeProvider?._id ?? null,
      }).catch((error) => {
        console.log('error product query', error)

        if (error?.response?.data === 'USUARIO_NO_ACTIVO') {
          logOut()
          return
        }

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
      console.log('error refresh products', error)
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
      console.log('error realtime refresh', error)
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

  const renderListEmpty = () => {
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
    if (state.status !== 'paginating') {
      return <View style={{ height: 20 }} />
    }

    return (
      <View style={styles.footerLoader}>
        <ActivityIndicator size="small" color="#2563eb" />
      </View>
    )
  }

  if (isLoadingReadProduct || !hasPermissionReadProduct) {
    return null
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#f6f8fa' }}>
      {/* HEADER NUEVO */}
      <View style={styles.headerContainer}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <TouchableOpacity onPress={() => navigation.goBack()} style={{ padding: 8, backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 10, marginRight: 10 }}>
              <Icon name="arrow-left" size={18} color="#fff" />
            </TouchableOpacity>
            <View>
              <Text style={styles.headerTitle}>Productos</Text>
              <Text style={styles.headerSubtitle}>Gestión de inventario</Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={styles.onlineBadge}>
              <View style={[styles.onlineDot, { backgroundColor: offline ? '#C7253E' : '#4CAF50' }]} />
              <Text style={{ color: '#fff', fontSize: 13, marginLeft: 4 }}>{offline ? 'Offline' : 'Online'}</Text>
            </View>
            <TouchableOpacity onPress={refreshProducts} style={{ marginLeft: 8, padding: 4, backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 10 }}>
              <Icon name="refresh-cw" size={18} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>
        {/* SEARCH BAR */}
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
            <Icon name="filter" size={18} color="#7F8487" />
          </TouchableOpacity>
        </View>
        {/* BOTONES PRINCIPALES */}
        {
          !offline && (
            <View style={styles.headerButtonsRow}>
              {hasPermissionCreateProduct && (
                <TouchableOpacity style={styles.headerButton} onPress={() => navigation.navigate('NewProduct')}>
                  <Icon name="plus" size={14} color="#fff" style={styles.headerButtonIcon} />
                  <Text style={styles.headerButtonText}>Nuevo</Text>
                </TouchableOpacity>
              )}
              {hasPermissionUpdateProduct && (
                <TouchableOpacity style={styles.headerButton} onPress={() => setOpenUpdate(true)}>
                  <Icon name="edit-2" size={14} color="#fff" style={styles.headerButtonIcon} />
                  <Text style={styles.headerButtonText}>Actualizar</Text>
                </TouchableOpacity>
              )}
              {hasPermissionReadProduct && (
                <TouchableOpacity style={styles.headerButton} onPress={() => setOpenPrint(true)}>
                  <Icon name="printer" size={14} color="#fff" style={styles.headerButtonIcon} />
                  <Text style={styles.headerButtonText}>Imprimir</Text>
                </TouchableOpacity>
              )}
            </View>
          )
        }
      </View>
      {
        !offline ?
          <View>
            {
              state.pendingRealtimeCount > 0 && (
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
              style={{ height: '70%' }}
              data={state.items}
              renderItem={({ item }) => renderItem({ item, navigation, offline })}
              keyExtractor={(item) => item._id}
              onEndReachedThreshold={0.5}
              onEndReached={loadNextPage}
              refreshing={state.status === 'refreshing'}
              onRefresh={refreshProducts}
              ListFooterComponent={renderListFooter}
              ListEmptyComponent={renderListEmpty}
            />
            <UpdatePrice open={openUpdate} onClose={() => setOpenUpdate(false)} updateQuery={refreshProducts} />
            <FilterProduct logout={logOut} open={openFilter} onClose={() => setOpenFilter(false)} activeBrand={activeBrand._id} activeCategorie={activeCategorie._id} activeProvider={activeProvider._id}
              selectCategorie={(item) => setActiveCategorie(item)}
              selectBrand={(item) => setActiveBrand(item)}
              selectProvider={(item) => setActiveProvider(item)}
            />
            <PrintProduct
              open={openPrint} onClose={() => setOpenPrint(false)}
            />
          </View>
          :
          <View>
            <Text style={styles.offlineMessage}>Estas en modo sin conexión</Text>
            <FlatList
              style={{ height: '70%' }}
              data={filteredArray}
              renderItem={({ item }) => renderItem({ item, navigation, offline })}
              keyExtractor={(item) => item._id}
            />
          </View>
      }
    </View>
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
  headerContainer: {
    backgroundColor: HEADER_BLUE,
    paddingTop: 40,
    paddingBottom: 18,
    paddingHorizontal: 15,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  headerTitle: {
    color: '#fff',
    fontSize: 20,
    fontWeight: 'bold',
  },
  headerSubtitle: {
    color: '#e0e7ff',
    fontSize: 13,
  },
  onlineBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  onlineDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  searchBarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 15,
    marginBottom: 10,
  },
  searchField: {
    flex: 1,
  },
  filterButton: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerButtonsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  headerButton: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 4,
    marginTop: 0,
    marginBottom: 0,
    minWidth: 110,
    justifyContent: 'center',
  },
  headerButtonIcon: {
    marginRight: 8,
  },
  headerButtonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: 'bold',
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
  offlineMessage: {
    fontSize: 14,
    color: '#C7253E',
    paddingHorizontal: 15,
    paddingVertical: 6,
    backgroundColor: '#ffeeee',
    borderRadius: 8,
    marginHorizontal: 10,
    marginVertical: 8,
    textAlign: 'center',
    fontWeight: '500',
  },
  realtimeBanner: {
    marginHorizontal: 10,
    marginTop: 10,
    marginBottom: 4,
    backgroundColor: '#eaf2ff',
    borderWidth: 1,
    borderColor: '#bfd5ff',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  realtimeBannerText: {
    flex: 1,
    color: '#1f3c88',
    fontSize: 13,
  },
  realtimeBannerButton: {
    backgroundColor: '#2563eb',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  realtimeBannerButtonText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 40,
  },
  emptyStateText: {
    marginTop: 10,
    color: '#6B7280',
    textAlign: 'center',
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
  }
});
