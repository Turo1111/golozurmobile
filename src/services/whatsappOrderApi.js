import apiClient from '../utils/client'

// Contrato HTTP para importar ventas desde texto pegado (un solo cliente por pedido).
export const parseWhatsappOrderText = (payload) => apiClient.post('/sale/whatsapp-parse', payload)

export const getWhatsappOrderSession = (id) => apiClient.get(`/sale/whatsapp-session/${id}`)

export const updateWhatsappOrderSession = (id, payload) => apiClient.patch(`/sale/whatsapp-session/${id}`, payload)

export const convertWhatsappOrderSession = (id, payload) => apiClient.post(`/sale/whatsapp-session/${id}/convertir`, payload ?? {})

export const getWhatsappAssortment = (id, index) => apiClient.get(`/sale/whatsapp-session/${id}/surtido/${index}`)

export const searchProductsForOrder = (input) =>
  apiClient.post('/product/search', { input, categoria: '', marca: '', proveedor: '' })
