import React, { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, View, Text, TextInput, TouchableOpacity, FlatList, StyleSheet, ScrollView } from 'react-native'
import { useAppDispatch, useAppSelector } from '../redux/hook'
import { getUser } from '../redux/userSlice'
import { setLoading, clearLoading } from '../redux/loadingSlice'
import { setAlert } from '../redux/alertSlice'
import useLocalStorage from '../hooks/useLocalStorage'
import apiClient from '../utils/client'
import Icon from 'react-native-vector-icons/Feather'
import usePermissionCheck from '../hooks/usePermissionCheck'
import { useFormik } from 'formik'
import * as Yup from 'yup'
import ClienteLocationPicker from './ClienteLocationPicker'
import FullScreenMapModal from './FullScreenMapModal'
import PhoneEditor from './PhoneEditor'
import useClientPhones from '../hooks/useClientPhones'
import useInternetStatus from '../hooks/useInternetStatus'
import { confirmDuplicate, getApiErrorMessage, isDuplicateResponse } from '../utils/duplicateAlert'
import {
    filterCachedClients,
    mergeCachedClients,
    readCachedClients,
    writeCachedClients
} from '../utils/offlineClients'

const initialsOf = (name) => {
    const parts = String(name || '').trim().split(/[\s.,]+/).filter(Boolean)
    if (parts.length === 0) return '?'
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export default function SelectClient({ cliente, setIdCliente, idCliente, hideTitle = false }) {

    const user = useAppSelector(getUser)
    const { data: userStorage } = useLocalStorage([], 'user')
    const dispatch = useAppDispatch()

    const [search, setSearch] = useState('')
    const [clients, setClients] = useState([])
    const [isLoadingList, setIsLoadingList] = useState(false)
    const [selectedId, setSelectedId] = useState(idCliente ?? null)
    const [showCreate, setShowCreate] = useState(false)
    const isConnected = useInternetStatus()

    useEffect(() => {
        setSelectedId(idCliente ?? null)
    }, [idCliente])

    const { hasPermission: hasPermissionCreateClient } = usePermissionCheck('create_client', () => { })

    const headers = useMemo(() => ({
        Authorization: `Bearer ${user.token || userStorage.token}`
    }), [user.token, userStorage.token])

    const fetchClients = async (q) => {
        setIsLoadingList(true)
        try {
            // Without connection the picker works from the cached list (clientStorage).
            if (!isConnected) {
                const cached = await readCachedClients()
                setClients(filterCachedClients(cached, q))
                return
            }
            const payload = q && q.trim() !== '' ? { input: q } : { input: '' }
            const { data } = await apiClient.post('/client/search', payload, { headers })
            const list = Array.isArray(data) ? data : []
            setClients(list)
            if (q && q.trim() !== '') {
                mergeCachedClients(list).catch(() => {})
            } else {
                writeCachedClients(list).catch(() => {})
            }
        } catch (e) {
            // Server error or a drop right before the request: fall back to the cache.
            const cached = await readCachedClients()
            setClients(filterCachedClients(cached, q))
        } finally {
            setIsLoadingList(false)
        }
    }

    useEffect(() => {
        const delay = setTimeout(() => {
            fetchClients(search)
        }, 300)
        return () => clearTimeout(delay)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search, isConnected])

    const handleSelect = (item) => {
        setSelectedId(item._id)
        setIdCliente(item._id)
        if (cliente && typeof cliente.setValue === 'function') {
            cliente.setValue(item.nombreCompleto)
        } else if (cliente && typeof cliente.onChangeText === 'function') {
            cliente.onChangeText(item.nombreCompleto)
        }
    }

    // --- Crear Cliente (pantalla completa, réplica de NewClient) ---
    const validationSchema = Yup.object().shape({
        nombreCompleto: Yup.string().required('El nombre completo es obligatorio').min(3, 'El nombre debe tener al menos 3 caracteres')
    })

    const phones = useClientPhones()
    const [location, setLocation] = useState(null)
    const [mapVisible, setMapVisible] = useState(false)

    const createClient = async (payload, allowDuplicate = false) => {
        dispatch(setLoading({ message: 'Creando cliente' }))
        const body = allowDuplicate ? { ...payload, allowDuplicate: true } : payload
        try {
            const { data } = await apiClient.post('/client', body, { headers })
            dispatch(clearLoading())
            dispatch(setAlert({ message: 'Cliente creado correctamente', type: 'success' }))
            const created = data && data._id ? data : { _id: Math.random().toString(36).slice(2), nombreCompleto: payload.nombreCompleto }
            if (data && data._id) mergeCachedClients([created]).catch(() => {})
            setClients((prev) => [created, ...prev])
            handleSelect(created)
            // Reset y volver a lista
            formik.resetForm()
            phones.reset()
            setLocation(null)
            setShowCreate(false)
        } catch (e) {
            dispatch(clearLoading())
            if (isDuplicateResponse(e)) {
                confirmDuplicate({ error: e, onConfirm: () => createClient(payload, true) })
                return
            }
            dispatch(setAlert({ message: getApiErrorMessage(e), type: 'error' }))
        }
    }

    const formik = useFormik({
        initialValues: {
            nombreCompleto: '',
            address: '',
            telefonos: [],
            lat: null,
            lng: null,
            description: ''
        },
        validationSchema,
        onSubmit: async (values) => {

            if (values.nombreCompleto === '') {
                dispatch(setAlert({ message: 'Debe agregar un nombre completo', type: 'warning' }))
                return
            }

            const flushed = phones.flushPending()
            if (!flushed.ok) {
                dispatch(setAlert({ message: flushed.error, type: 'error' }))
                return
            }

            const payload = {
                ...values,
                telefonos: flushed.telefonos,
                telefonoActivo: flushed.telefonoActivo
            }
            await createClient(payload)
        }
    })

    useEffect(() => {
        if (location?.lat && location?.lng) {
            formik.setFieldValue('lat', location.lat)
            formik.setFieldValue('lng', location.lng)
            if (location.address) formik.setFieldValue('address', location.address)
        } else {
            formik.setFieldValue('lat', null)
            formik.setFieldValue('lng', null)
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [location])

    const activeId = idCliente ?? selectedId
    const selectedFromList = clients.find((item) => String(item._id) === String(activeId))
    const selectedName = selectedFromList?.nombreCompleto || cliente?.value || ''

    const renderItem = ({ item }) => {
        const active = Boolean(activeId) && String(activeId) === String(item._id)
        return (
            <TouchableOpacity
                style={[styles.clientRow, active && styles.clientRowActive]}
                onPress={() => handleSelect(item)}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
            >
                <View style={[styles.avatar, active && styles.avatarActive]}>
                    <Text style={[styles.avatarText, active && styles.avatarTextActive]}>
                        {initialsOf(item.nombreCompleto)}
                    </Text>
                </View>
                <View style={styles.clientInfo}>
                    <Text style={styles.clientName} numberOfLines={1}>{item.nombreCompleto}</Text>
                    {!!item.telefonoActivo && (
                        <View style={styles.clientMetaRow}>
                            <Icon name="phone" size={12} color="#64748b" />
                            <Text style={styles.clientMeta} numberOfLines={1}>{item.telefonoActivo}</Text>
                        </View>
                    )}
                    {!!item.address && (
                        <View style={styles.clientMetaRow}>
                            <Icon name="map-pin" size={12} color="#64748b" />
                            <Text style={styles.clientMeta} numberOfLines={1}>{item.address}</Text>
                        </View>
                    )}
                </View>
                {active
                    ? <Icon name="check-circle" size={20} color="#2563eb" />
                    : <Icon name="chevron-right" size={18} color="#94a3b8" />}
            </TouchableOpacity>
        )
    }

    return (
        <View style={styles.container}>
            {!showCreate && (
                <>
                    {!hideTitle && (
                        <View style={styles.headerRow}>
                            <Text style={styles.title}>Seleccionar cliente</Text>
                            <Text style={styles.subtitle}>Elegí el cliente de la venta</Text>
                        </View>
                    )}

                    {!!(activeId && selectedName) && (
                        <View style={styles.selectedCard}>
                            <View style={styles.selectedIcon}>
                                <Icon name="check" size={14} color="#fff" />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.selectedLabel}>Cliente seleccionado</Text>
                                <Text style={styles.selectedName} numberOfLines={1}>{selectedName}</Text>
                            </View>
                        </View>
                    )}

                    <View style={styles.searchBar}>
                        <Icon name="search" size={16} color="#64748b" />
                        <TextInput
                            style={styles.searchInput}
                            placeholder="Buscar cliente por nombre..."
                            placeholderTextColor="#64748b"
                            value={search}
                            onChangeText={setSearch}
                            autoCorrect={false}
                            returnKeyType="search"
                        />
                        {search.length > 0 && (
                            <TouchableOpacity
                                style={styles.clearButton}
                                onPress={() => setSearch('')}
                                accessibilityRole="button"
                                accessibilityLabel="Limpiar búsqueda"
                                hitSlop={6}
                            >
                                <Icon name="x" size={16} color="#64748b" />
                            </TouchableOpacity>
                        )}
                        {hasPermissionCreateClient && (
                            <TouchableOpacity
                                style={styles.addInline}
                                onPress={() => setShowCreate(true)}
                                accessibilityRole="button"
                                accessibilityLabel="Nuevo cliente"
                                hitSlop={4}
                            >
                                <Icon name="user-plus" size={18} color="#fff" />
                            </TouchableOpacity>
                        )}
                    </View>

                    {!isConnected && (
                        <View style={styles.offlineBanner}>
                            <Icon name="wifi-off" size={14} color="#9a3412" />
                            <Text style={styles.offlineBannerText}>Sin conexión. Mostrando clientes guardados.</Text>
                        </View>
                    )}

                    <FlatList
                        style={{ flex: 1 }}
                        data={clients}
                        keyExtractor={(item) => item._id?.toString?.() || String(item._id)}
                        renderItem={renderItem}
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                        ListEmptyComponent={
                            <View style={styles.emptyBox}>
                                {isLoadingList
                                    ? <ActivityIndicator color="#2563eb" />
                                    : <Icon name={!isConnected ? 'wifi-off' : 'users'} size={40} color="#cbd5e1" />}
                                <Text style={styles.emptyText}>
                                    {isLoadingList
                                        ? 'Buscando clientes...'
                                        : !isConnected
                                            ? 'No hay clientes guardados sin conexión'
                                            : search.trim()
                                                ? `No se encontró "${search.trim()}"`
                                                : 'Todavía no hay clientes'}
                                </Text>
                            </View>
                        }
                        contentContainerStyle={{ paddingBottom: 16, flexGrow: clients.length === 0 ? 1 : undefined }}
                    />
                </>
            )}

            {showCreate && hasPermissionCreateClient && (
                <View style={{ flex: 1 }}>
                    {/* Formulario (sin header de pantalla completa) */}
                    <ScrollView style={{ flex: 1 }}>
                        <View style={styles.sectionContainer}>
                            <View style={styles.sectionHeader}>
                                <View style={[styles.sectionIcon, { backgroundColor: '#EBF5FF' }]}>
                                    <Icon name="user" size={18} color="#2563eb" />
                                </View>
                                <Text style={styles.sectionTitle}>Información del Cliente</Text>
                            </View>

                            <View style={styles.fieldContainer}>
                                <Text style={styles.fieldLabel}>Nombre Completo *</Text>
                                <TextInput
                                    style={[
                                        styles.input,
                                        formik.errors.nombreCompleto && formik.touched.nombreCompleto && styles.inputError
                                    ]}
                                    value={formik.values.nombreCompleto}
                                    onChangeText={formik.handleChange('nombreCompleto')}
                                    onBlur={formik.handleBlur('nombreCompleto')}
                                    placeholder="Ingrese el nombre completo del cliente"
                                />
                                {formik.errors.nombreCompleto && formik.touched.nombreCompleto && (
                                    <Text style={styles.errorText}>{formik.errors.nombreCompleto}</Text>
                                )}
                            </View>

                            <PhoneEditor
                                telefonos={phones.telefonos}
                                telefonoActivo={phones.telefonoActivo}
                                telefonoInput={phones.telefonoInput}
                                error={phones.error}
                                onChangeInput={phones.setTelefonoInput}
                                onAdd={phones.addTelefono}
                                onRemove={phones.removeTelefono}
                                onSelect={phones.selectTelefono}
                            />
                        </View>

                        <View style={styles.sectionContainer}>
                            <View style={styles.sectionHeader}>
                                <View style={[styles.sectionIcon, { backgroundColor: '#ECFDF5' }]}>
                                    <Icon name="map-pin" size={18} color="#10B981" />
                                </View>
                                <Text style={styles.sectionTitle}>Ubicación</Text>
                            </View>

                            <View style={{ marginTop: 0 }}>

                                {location?.address && (
                                    <Text style={{ marginTop: 6, color: '#64748b' }}>{location.address}</Text>
                                )}
                                <View style={{ position: 'relative' }}>
                                    <ClienteLocationPicker value={location} onChange={setLocation} height={320} allowDevicePrefill />
                                    <TouchableOpacity
                                        onPress={() => setMapVisible(true)}
                                        style={{ position: 'absolute', top: 80, right: 5, backgroundColor: '#FFF', borderRadius: 22, width: 44, height: 44, alignItems: 'center', justifyContent: 'center', elevation: 3 }}
                                        accessibilityRole="button"
                                    >
                                        <Icon name="maximize" size={18} color="#000" />
                                    </TouchableOpacity>
                                </View>
                            </View>
                        </View>

                    </ScrollView>

                    <View style={styles.buttonContainer}>
                        <TouchableOpacity
                            style={styles.cancelButton}
                            onPress={() => setShowCreate(false)}
                        >
                            <Icon name="x" size={16} color="#fff" style={{ marginRight: 8 }} />
                            <Text style={styles.buttonText}>Cancelar</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={styles.saveButton}
                            onPress={() => formik.handleSubmit()}
                        >
                            <Icon name="save" size={16} color="#fff" style={{ marginRight: 8 }} />
                            <Text style={styles.buttonText}>Guardar</Text>
                        </TouchableOpacity>
                    </View>
                    {mapVisible && (
                        <FullScreenMapModal
                            visible={mapVisible}
                            initialValue={location}
                            allowDevicePrefill
                            onClose={() => setMapVisible(false)}
                            onConfirm={(loc) => {
                                setLocation(loc || null)
                                setMapVisible(false)
                            }}
                        />
                    )}
                </View>
            )}
        </View>
    )
}

const styles = StyleSheet.create({
    container: {
        flex: 1
    },
    headerRow: {
        paddingBottom: 8
    },
    title: {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#0f172a'
    },
    subtitle: {
        fontSize: 12,
        color: '#64748b',
        marginTop: 2
    },
    selectedCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#eff6ff',
        borderWidth: 1,
        borderColor: '#bfdbfe',
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 10,
        marginBottom: 10
    },
    selectedIcon: {
        width: 26,
        height: 26,
        borderRadius: 13,
        backgroundColor: '#2563eb',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 10
    },
    selectedLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: '#1d4ed8'
    },
    selectedName: {
        fontSize: 14,
        fontWeight: '700',
        color: '#0f172a'
    },
    searchBar: {
        backgroundColor: '#fff',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        borderRadius: 12,
        flexDirection: 'row',
        alignItems: 'center',
        paddingLeft: 12,
        paddingRight: 4,
        minHeight: 48,
        marginBottom: 10,
    },
    searchInput: {
        flex: 1,
        height: 46,
        fontSize: 15,
        color: '#0f172a',
        paddingHorizontal: 8,
        paddingVertical: 0,
    },
    clearButton: {
        width: 36,
        height: 36,
        alignItems: 'center',
        justifyContent: 'center',
    },
    addInline: {
        width: 40,
        height: 40,
        borderRadius: 10,
        backgroundColor: '#2563eb',
        alignItems: 'center',
        justifyContent: 'center',
        marginLeft: 4,
    },
    input: {
        borderWidth: 1,
        borderColor: '#e5e7eb',
        borderRadius: 10,
        padding: 10,
        fontSize: 14,
        backgroundColor: '#fff',
        marginBottom: 8,
    },
    clientRow: {
        backgroundColor: '#fff',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        borderRadius: 14,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 12,
        marginBottom: 8,
        minHeight: 64,
    },
    clientRowActive: {
        backgroundColor: '#eff6ff',
        borderColor: '#2563eb'
    },
    avatar: {
        width: 42,
        height: 42,
        borderRadius: 21,
        backgroundColor: '#e0e7ff',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 10,
    },
    avatarActive: {
        backgroundColor: '#2563eb'
    },
    avatarText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#3730a3'
    },
    avatarTextActive: {
        color: '#fff'
    },
    clientInfo: {
        flex: 1,
        marginRight: 8,
    },
    clientName: {
        fontSize: 15,
        fontWeight: '700',
        color: '#0f172a',
    },
    clientMetaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 3,
    },
    clientMeta: {
        fontSize: 12,
        color: '#64748b',
        marginLeft: 5,
        flex: 1,
    },
    emptyBox: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 36,
        paddingHorizontal: 24,
        flex: 1,
    },
    emptyText: {
        fontSize: 14,
        color: '#64748b',
        marginTop: 10,
        textAlign: 'center',
    },
    offlineBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fff7ed',
        borderWidth: 1,
        borderColor: '#fed7aa',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 9,
        marginBottom: 8,
    },
    offlineBannerText: {
        color: '#9a3412',
        fontSize: 12,
        marginLeft: 8,
        flex: 1,
    },
    // --- estilos equivalentes a NewClient ---
    headerContainer: {
        backgroundColor: '#2563eb',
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
    fieldContainer: {
        marginBottom: 16,
    },
    fieldLabel: {
        fontSize: 14,
        color: '#7F8487',
        marginBottom: 5,
    },
    inputError: {
        borderColor: '#ef4444',
    },
    errorText: {
        color: '#ef4444',
        fontSize: 12,
        marginTop: 4,
    },
    telefonoContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    telefonoInput: {
        flex: 1,
        borderWidth: 1,
        borderColor: '#e5e7eb',
        borderRadius: 10,
        padding: 10,
        fontSize: 14,
        backgroundColor: '#fff',
    },
    addButton: {
        backgroundColor: '#2366CB',
        width: 40,
        height: 40,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.1,
        shadowRadius: 2,
        elevation: 2,
    },
    telefonosList: {
        marginTop: 12,
    },
    telefonoItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#f8fafc',
        padding: 10,
        borderRadius: 8,
        marginBottom: 8,
        borderWidth: 1,
        borderColor: '#e5e7eb',
    },
    telefonoText: {
        fontSize: 14,
        color: '#64748b',
    },
    removeButtonContainer: {
        padding: 6,
    },
    buttonContainer: {
        flexDirection: 'row',
        justifyContent: 'space-around',
        marginVertical: 15,
        paddingHorizontal: 15,
    },
    cancelButton: {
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
    },
    saveButton: {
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
    },
    buttonText: {
        color: '#fff',
        fontSize: 14,
        fontWeight: '600',
        fontFamily: 'Cairo-Bold',
    },
})


