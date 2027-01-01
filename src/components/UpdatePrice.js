import { Text, TouchableOpacity, View } from 'react-native'
import React from 'react'
import Button from './Button'
import ModalContainer from './ModalContainer';
import TextField from './form/TextField';
import CatalogSelect from './form/CatalogSelect';
import FormField from './form/FormField';
import { useFormik } from 'formik';
import { useAppSelector } from '../redux/hook';
import { getUser } from '../redux/userSlice';
import apiClient from '../utils/client';
import { useDispatch } from 'react-redux';
import { setAlert } from '../redux/alertSlice';
import useLocalStorage from '../hooks/useLocalStorage';
import Icon from 'react-native-vector-icons/Feather'
import { clearLoading, setLoading } from '../redux/loadingSlice';

// Prefilled '0' stays hidden so the placeholder shows and the user can type
// without deleting first.
const toFieldText = (value) => {
  if (value === 0 || value === '0' || value === '' || value === null || value === undefined) return ''
  return String(value)
}

const validate = (values) => {
  const errors = {}
  if (!(Number(values.porcentaje) > 0)) {
    errors.porcentaje = 'Ingresá un porcentaje mayor a 0.'
  }
  if (!values.categoria && !values.marca && !values.proveedor) {
    errors.filtros = 'Elegí al menos un filtro.'
  }
  return errors
}

export default function UpdatePrice({ open, onClose, updateQuery }) {

  const user = useAppSelector(getUser)
  const { data: userStorage } = useLocalStorage([], 'user')
  const dispatch = useDispatch()

  const formik = useFormik({
    initialValues: {
      categoria: '',
      NameCategoria: '',
      proveedor: '',
      NameProveedor: '',
      marca: '',
      NameMarca: '',
      porcentaje: '0'
    },
    validate,
    onSubmit: (formValue) => {
      // Name* keys are only for the visible labels; the API payload keeps its shape.
      const { NameCategoria, NameProveedor, NameMarca, ...payload } = formValue
      dispatch(setLoading({
        message: `Actualizando producto`
      }))
      apiClient.patch(`/product`, payload,
        {
          headers: {
            Authorization: `Bearer ${user.token || userStorage.token}` // Agregar el token en el encabezado como "Bearer {token}"
          }
        })
        .then(async (response) => {
          await updateQuery()
          formik.resetForm()
          onClose(); dispatch(clearLoading())
        })
        .catch(e => {
          console.log("error", e); dispatch(clearLoading())
          dispatch(setAlert({
            message: `${e.response?.data || 'Ocurrio un error'}`,
            type: 'error'
          }))
        })
    }
  })

  return (
    <ModalContainer
      openModal={open}
      onClose={onClose}
      header={true}
      title='Actualizar precios'
      height={'auto'}
    >
      <CatalogSelect
        name="Categoría"
        path="categorie"
        value={formik.values.categoria}
        label={formik.values.NameCategoria || ''}
        onChange={(id, item) => {
          formik.setValues((prev) => ({ ...prev, categoria: id, NameCategoria: item?.descripcion || '' }))
        }}
      />
      <CatalogSelect
        name="Proveedor"
        path="provider"
        value={formik.values.proveedor}
        label={formik.values.NameProveedor || ''}
        onChange={(id, item) => {
          formik.setValues((prev) => ({ ...prev, proveedor: id, NameProveedor: item?.descripcion || '' }))
        }}
      />
      <CatalogSelect
        name="Marca"
        path="brand"
        value={formik.values.marca}
        label={formik.values.NameMarca || ''}
        onChange={(id, item) => {
          formik.setValues((prev) => ({ ...prev, marca: id, NameMarca: item?.descripcion || '' }))
        }}
      />
      {formik.submitCount > 0 && formik.errors.filtros ? (
        <FormField error={formik.errors.filtros} />
      ) : null}
      <TextField
        variant="numeric"
        label="Porcentaje"
        required
        placeholder="Ej: 10"
        value={toFieldText(formik.values.porcentaje)}
        onChangeText={(text) => formik.setFieldValue('porcentaje', text)}
        error={formik.submitCount > 0 ? formik.errors.porcentaje : undefined}
      />
      <View style={{ flexDirection: 'row', justifyContent: 'space-around', marginVertical: 15 }}>
        {/* <Button text={'Cancelar'} onPress={onClose} />
        <Button text={'Aceptar'} onPress={onClose} /> */}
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
          onPress={onClose}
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
          <Icon name="filter" size={16} color="#fff" style={{ marginRight: 8 }} />
          <Text style={{
            color: '#fff',
            fontSize: 14,
            fontWeight: '600',
            fontFamily: 'Cairo-Bold'
          }}>
            Aplicar
          </Text>
        </TouchableOpacity>
      </View>
    </ModalContainer>
  )
}
