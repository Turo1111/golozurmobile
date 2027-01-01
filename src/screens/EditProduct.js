import { ScrollView, StyleSheet, Text, View } from 'react-native'
import React, { useContext, useEffect, useState } from 'react'
import Button from '../components/Button'
import { useFormik } from 'formik'
import TextField from '../components/form/TextField'
import CatalogSelect from '../components/form/CatalogSelect'
import apiClient from '../utils/client'
import { useAppDispatch, useAppSelector } from '../redux/hook'
import { getUser } from '../redux/userSlice'
import { clearLoading, getLoading, setLoading } from '../redux/loadingSlice'
import { setAlert } from '../redux/alertSlice'
import { io } from 'socket.io-client'
import useLocalStorage from '../hooks/useLocalStorage'
import { TouchableOpacity } from 'react-native'
import Icon from 'react-native-vector-icons/Feather'
import { OfflineContext } from '../context.js/contextOffline'
import Constants from 'expo-constants';
import { confirmDuplicate, getApiErrorMessage, isDuplicateResponse } from '../utils/duplicateAlert'

const DB_HOST = Constants.expoConfig?.extra?.DB_HOST;

const HEADER_BLUE = '#2563eb';

// Prefilled numeric zeros stay hidden so the placeholder (0 / 0.00) shows and
// the user can type without deleting first.
const toFieldText = (value) => {
  if (value === 0 || value === '0' || value === '' || value === null || value === undefined) return ''
  return String(value)
}

const validateProduct = (values) => {
  const errors = {}
  if (String(values.descripcion ?? '').trim() === '') {
    errors.descripcion = 'Ingresá la descripción del producto.'
  }
  if (!(Number(values.stock) > 0)) {
    errors.stock = 'Ingresá un stock inicial mayor a 0.'
  }
  if (!(Number(values.precioUnitario) > 0)) {
    errors.precioUnitario = 'Ingresá un precio unitario mayor a 0.'
  }
  if (!values.categoria) {
    errors.categoria = 'Elegí una categoría.'
  }
  if (!values.marca) {
    errors.marca = 'Elegí una marca.'
  }
  if (!values.proveedor) {
    errors.proveedor = 'Elegí un proveedor.'
  }
  return errors
}

export default function EditProduct({ route, navigation }) {

  const { id, details } = route.params;
  const user = useAppSelector(getUser)
  const { data: userStorage } = useLocalStorage([], 'user')
  const loading = useAppSelector(getLoading)
  const dispatch = useAppDispatch();
  const { offline } = useContext(OfflineContext)

  const submitProduct = (formValue, allowDuplicate = false) => {
    dispatch(setLoading({
      message: `Cargando nuevos productos`
    }))
    const payload = allowDuplicate ? { ...formValue, allowDuplicate: true } : formValue
    apiClient.patch(`/product/${id}`, payload,
      {
        headers: {
          Authorization: `Bearer ${user.token || userStorage.token}` // Agregar el token en el encabezado como "Bearer {token}"
        }
      })
      .then(async (r) => {
        dispatch(setAlert({
          message: `Producto modificado correctamente`,
          type: 'success'
        }))
        dispatch(clearLoading())
        navigation.navigate('Product')
      })
      .catch(e => {
        console.log('error', e)
        dispatch(clearLoading())
        if (isDuplicateResponse(e)) {
          confirmDuplicate({ error: e, onConfirm: () => submitProduct(formValue, true) })
          return
        }
        dispatch(setAlert({
          message: getApiErrorMessage(e),
          type: 'error'
        }))
      })
  }

  const formik = useFormik({
    initialValues: initialValues(details),
    validate: validateProduct,
    onSubmit: (formValue) => {
      submitProduct(formValue)
    }
  })

  useEffect(() => {
    const socket = io(DB_HOST)
    socket.on(`/product`, (socket) => {
      setDetails((prevData) => {
        if (socket.data._id === id) {
          return socket.data
        }
        return prevData
      })
    })
    return () => {
      socket.disconnect();
    };
  }, [id])

  return (
    <View style={{ width: '100%', height: '100%' }}>
      {/* HEADER NUEVO */}
      <View style={styles.headerContainer}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <TouchableOpacity onPress={() => navigation.goBack()} style={{ padding: 8, backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 10, marginRight: 10 }}>
              <Icon name="arrow-left" size={18} color="#fff" />
            </TouchableOpacity>
            <View>
              <Text style={styles.headerTitle}>Editar Producto</Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={styles.onlineBadge}>
              <View style={[styles.onlineDot, { backgroundColor: offline ? '#C7253E' : '#4CAF50' }]} />
              <Text style={{ color: '#fff', fontSize: 13, marginLeft: 4 }}>{offline ? 'Offline' : 'Online'}</Text>
            </View>
          </View>
        </View>
      </View>

      <ScrollView style={{ flex: 1 }}>
        {/* INFORMACIÓN BÁSICA */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionIcon, { backgroundColor: '#EBF5FF' }]}>
              <Icon name="info" size={18} color="#2563eb" />
            </View>
            <Text style={styles.sectionTitle}>Información Básica</Text>
          </View>

          <TextField
            label="Descripción del producto"
            required
            placeholder="Ej: Coca Cola 350 ml"
            value={formik.values.descripcion}
            onChangeText={(text) => formik.setFieldValue('descripcion', text)}
            error={formik.submitCount > 0 ? formik.errors.descripcion : undefined}
          />

          <TextField
            variant="numeric"
            label="Stock inicial"
            required
            placeholder="0"
            value={toFieldText(formik.values.stock)}
            onChangeText={(text) => formik.setFieldValue('stock', text)}
            error={formik.submitCount > 0 ? formik.errors.stock : undefined}
          />

          <TextField
            variant="currency"
            label="Precio unitario"
            required
            placeholder="0.00"
            value={toFieldText(formik.values.precioUnitario)}
            onChangeText={(text) => formik.setFieldValue('precioUnitario', text)}
            error={formik.submitCount > 0 ? formik.errors.precioUnitario : undefined}
          />

          <TextField
            variant="currency"
            label="Precio de compra"
            placeholder="0.00"
            helper="Opcional."
            value={toFieldText(formik.values.precioCompra)}
            onChangeText={(text) => formik.setFieldValue('precioCompra', text)}
          />

          <TextField
            variant="currency"
            label="Precio con Descuento (Opcional)"
            placeholder="0.00"
            helper="Opcional."
            value={toFieldText(formik.values.precioDescuento)}
            onChangeText={(text) => formik.setFieldValue('precioDescuento', text)}
          />
        </View>

        {/* CATEGORIZACIÓN */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionIcon, { backgroundColor: '#ECFDF5' }]}>
              <Icon name="tag" size={18} color="#10B981" />
            </View>
            <Text style={styles.sectionTitle}>Categorización</Text>
          </View>

          <CatalogSelect
            name="Categoría"
            path="categorie"
            creatable
            renamable
            required
            value={formik.values.categoria}
            label={formik.values.NameCategoria}
            onChange={(id, item) => {
              formik.setValues((prev) => ({ ...prev, categoria: id, NameCategoria: item?.descripcion || '' }))
            }}
            error={formik.submitCount > 0 ? formik.errors.categoria : undefined}
          />

          <CatalogSelect
            name="Marca"
            path="brand"
            creatable
            renamable
            required
            value={formik.values.marca}
            label={formik.values.NameMarca}
            onChange={(id, item) => {
              formik.setValues((prev) => ({ ...prev, marca: id, NameMarca: item?.descripcion || '' }))
            }}
            error={formik.submitCount > 0 ? formik.errors.marca : undefined}
          />

          <CatalogSelect
            name="Proveedor"
            path="provider"
            creatable
            renamable
            required
            value={formik.values.proveedor}
            label={formik.values.NameProveedor}
            onChange={(id, item) => {
              formik.setValues((prev) => ({ ...prev, proveedor: id, NameProveedor: item?.descripcion || '' }))
            }}
            error={formik.submitCount > 0 ? formik.errors.proveedor : undefined}
          />

        </View>
        {/* Extras */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionIcon, { backgroundColor: '#FEE2E2' }]}>
              <Icon name="bookmark" size={18} color="#EF4444" />
            </View>
            <Text style={styles.sectionTitle}>Extras</Text>
          </View>

          <TextField
            label="Sabor"
            placeholder="Ej: Sabor del producto"
            value={formik.values.sabor}
            onChangeText={(text) => formik.setFieldValue('sabor', text)}
          />

          <TextField
            label="Código de barras"
            placeholder="Ej: 1234567890"
            value={formik.values.codigoBarra}
            onChangeText={(text) => formik.setFieldValue('codigoBarra', text)}
          />

        </View>
      </ScrollView>

      <View style={styles.buttonContainer}>
        {/* <Button text={'Cancelar'} onPress={() => navigation.goBack()} />
        <Button text={'Aceptar'} onPress={formik.handleSubmit} /> */}
        <TouchableOpacity
          style={{
            flex: 1,
            margin: 4,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: '#6B7280',
            paddingVertical: 12,
            paddingHorizontal: 20,
            borderRadius: 10,
            minWidth: 120,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.1,
            shadowRadius: 3,
            elevation: 3,
          }}
          onPress={() => navigation.goBack()}
        >
          <Icon name="x" size={16} color="#fff" style={{ marginRight: 8 }} />
          <Text style={{
            color: '#fff',
            fontSize: 14,
            fontWeight: '600',
            fontFamily: 'Cairo-Bold'
          }}>
            Cancelar
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={{
            flex: 1,
            margin: 4,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: '#2366CB',
            paddingVertical: 12,
            paddingHorizontal: 20,
            borderRadius: 10,
            minWidth: 120,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.1,
            shadowRadius: 3,
            elevation: 3,
          }}
          onPress={formik.handleSubmit}
        >
          <Icon name="save" size={16} color="#fff" style={{ marginRight: 8 }} />
          <Text style={{
            color: '#fff',
            fontSize: 14,
            fontWeight: '600',
            fontFamily: 'Cairo-Bold'
          }}>
            Guardar
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  headerContainer: {
    backgroundColor: HEADER_BLUE,
    paddingTop: 50,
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
  // New styles for redesigned form
  sectionContainer: {
    backgroundColor: '#fff',
    borderRadius: 10,
    marginHorizontal: 15,
    marginTop: 15,
    paddingHorizontal: 15,
    paddingVertical: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 15,
  },
  sectionIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  buttonContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginVertical: 15,
    paddingHorizontal: 15,
  },
})

function initialValues(item) {
  return {
    _id: item?._id || "",
    descripcion: item?.descripcion || "",
    codigoBarra: item?.codigoBarra || "",
    stock: (item?.stock)?.toString() || 0,
    bulto: item?.bulto !== undefined ? (item?.bulto)?.toString() : 0,
    peso: {
      cantidad: item?.peso?.cantidad !== undefined ? (item?.peso?.cantidad).toString() : 0,
      unidad: item?.peso?.unidad !== undefined ? item?.peso?.unidad : "unidad"
    },
    categoria: item?.categoria || '',
    marca: item?.marca || '',
    proveedor: item?.proveedor || '',
    NameCategoria: item?.NameCategoria || '',
    NameMarca: item?.NameMarca || '',
    NameProveedor: item?.NameProveedor || '',
    sabor: item?.sabor || '',
    precioBulto: item?.precioBulto !== undefined ? (item?.precioBulto)?.toString() : 0,
    precioCompra: item?.precioCompra !== undefined ? (item?.precioCompra)?.toString() : 0,
    precioUnitario: item?.precioUnitario !== undefined ? (item?.precioUnitario)?.toString() : 0,
    precioDescuento: item?.precioDescuento !== undefined ? (item?.precioDescuento)?.toString() : 0
  }
}