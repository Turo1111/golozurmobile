import { Alert } from 'react-native'

const ENTITY_PHRASES = {
  BRAND: { existing: 'la marca', similar: 'a la marca' },
  CATEGORIE: { existing: 'la categoría', similar: 'a la categoría' },
  PROVIDER: { existing: 'el proveedor', similar: 'al proveedor' },
  CITY: { existing: 'la ciudad', similar: 'a la ciudad' },
  PRODUCT: { existing: 'el producto', similar: 'al producto' },
  CLIENT: { existing: 'el cliente', similar: 'al cliente' }
}

export const isDuplicateResponse = (error) => {
  const data = error?.response?.data
  return (
    error?.response?.status === 409 &&
    data !== null &&
    typeof data === 'object' &&
    typeof data.error === 'string' &&
    data.error.startsWith('DUPLICATE_')
  )
}

export const getApiErrorMessage = (error, fallback = 'Ocurrió un error') => {
  const data = error?.response?.data
  if (typeof data === 'string' && data.trim() !== '') return data
  if (data !== null && typeof data === 'object') {
    if (typeof data.message === 'string' && data.message.trim() !== '') return data.message
    if (typeof data.error === 'string' && data.error.trim() !== '') return data.error
  }
  return fallback
}

const describeDuplicate = (data) => {
  // Clientes: el backend arma un mensaje específico (teléfono / cercanía / ambos).
  if (data?.error === 'DUPLICATE_CLIENT' && typeof data?.message === 'string' && data.message.trim() !== '') {
    const message = data.message.trim()
    return /[.!?]$/.test(message) ? message : `${message}.`
  }

  const entityCode = String(data?.error || '').replace(/^DUPLICATE_/, '')
  const phrase = ENTITY_PHRASES[entityCode] || { existing: 'el registro', similar: 'al registro' }
  const matchType = data?.matchType || (data?.existing ? 'exact' : 'similar')

  if (matchType === 'similar') {
    const candidate = data?.candidates?.[0]
    const name = candidate?.descripcion || data?.existing?.descripcion || ''
    const score = Number(candidate?.score)
    const percent = Number.isFinite(score) ? ` (${Math.round(score * 100)}% similar)` : ''
    return `Se parece ${phrase.similar} existente: "${name}"${percent}.`
  }

  const name = data?.existing?.descripcion || data?.candidates?.[0]?.descripcion || ''
  return `Ya existe ${phrase.existing} con ese nombre: "${name}".`
}

/**
 * Muestra un diálogo con Cancelar / Continuar ante una respuesta 409 de duplicado.
 * Continuar ejecuta onConfirm (el caller reenvía el request con allowDuplicate: true).
 */
export const confirmDuplicate = ({ error, onConfirm }) => {
  const detail = describeDuplicate(error?.response?.data)
  Alert.alert(
    'Posible duplicado',
    `${detail} ¿Crear el registro igualmente?`,
    [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Continuar', onPress: onConfirm }
    ],
    { cancelable: true }
  )
}
