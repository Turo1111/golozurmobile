import { createContext, useCallback, useEffect, useRef, useState } from "react";
import apiClient from "../utils/client";
import useLocalStorage from "../hooks/useLocalStorage";
import { useAppDispatch, useAppSelector } from "../redux/hook";
import { clearLoading, setLoading } from "../redux/loadingSlice";
import { getUser } from "../redux/userSlice";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { setAlert } from "../redux/alertSlice";

export const OfflineContext = createContext();

// Time between automatic sync attempts for queued sales.
export const SYNC_RETRY_MS = 30000;

const saveDataStorage = async (value, key) => {
  try {
    const jsonValue = JSON.stringify(value);
    await AsyncStorage.setItem(key, jsonValue);
  } catch (e) {
  }
};

const getDataStorage = async (key) => {
  try {
    const jsonValue = await AsyncStorage.getItem(key);
    return jsonValue ? JSON.parse(jsonValue) : [];
  } catch (error) {
    console.error('Error getting data from storage:', error);
    return [];
  }
};

export const OfflineProvider = ({ children }) => {

  const dispatch = useAppDispatch();
  const user = useAppSelector(getUser)
  const { data: userStorage } = useLocalStorage([], 'user')
  const [sales, setSales] = useState([]);
  const [offline, setOffline] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [nextSyncAt, setNextSyncAt] = useState(null)
  const [lastSyncFailed, setLastSyncFailed] = useState(false)
  const syncingRef = useRef(false)
  const syncTimerRef = useRef(null)

  // CCA-MOB-05 / D45: each queued sale is confirmed on its own and removed only after the
  // server acknowledges it. A failure keeps the rest queued instead of discarding the whole
  // array, and a retry is safe because the sale carries a stable clientOperationId.
  const syncPendingSales = useCallback(async () => {
    if (syncingRef.current) {
      return { synced: 0, failed: 0, skipped: true };
    }

    syncingRef.current = true;
    setSyncing(true);

    try {
      const saleStorage = await getDataStorage('saleStorage');
      const queued = Array.isArray(saleStorage) ? saleStorage : [];

      if (queued.length === 0) {
        setSales([]);
        setLastSyncFailed(false);
        return { synced: 0, failed: 0 };
      }

      const headers = { Authorization: `Bearer ${user?.token || userStorage?.token}` };
      const stillQueued = [];
      let synced = 0;

      for (const sale of queued) {
        try {
          const response = await apiClient.post('/sale', sale, { headers });
          if (sale.whatsappOrderSessionId && response?.data?._id) {
            try {
              await apiClient.post(
                `/sale/whatsapp-session/${sale.whatsappOrderSessionId}/convertir`,
                { saleId: response.data._id },
                { headers }
              );
            } catch (markError) {
              console.log('error marcando sesion de texto convertida', markError?.response?.status || markError?.message);
            }
          }
          synced += 1;
        } catch (e) {
          console.log('error post sale', e?.response?.status || e?.message);
          stillQueued.push(sale);
        }
      }

      await saveDataStorage(stillQueued, 'saleStorage');
      setSales(stillQueued);
      setLastSyncFailed(stillQueued.length > 0);
      return { synced, failed: stillQueued.length };
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  }, [user?.token, userStorage?.token]);

  // Manual attempt ("Intentar sincronizar"): runs now and restarts the countdown.
  const syncNow = useCallback(async () => {
    if (syncTimerRef.current) {
      clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }

    const result = await syncPendingSales();
    setNextSyncAt(Date.now() + SYNC_RETRY_MS);
    return result;
  }, [syncPendingSales]);

  const setModeOffline = async () => {
    const newOfflineState = !offline;
    setOffline(newOfflineState); // Cambio el estado de la conexión a offline
    await AsyncStorage.setItem('offlineStorage', JSON.stringify(newOfflineState));

    if (newOfflineState) {
      return;
    }

    dispatch(setLoading({
      message: `Guardando ventas`
    }));

    try {
      const result = await syncPendingSales();
      if (result.failed > 0) {
        dispatch(setAlert({
          message: `${result.failed} venta(s) no se pudieron guardar. Siguen pendientes de sincronizar.`,
          type: 'error'
        }));
      }
    } finally {
      dispatch(clearLoading());
    }
  }

  const createSale = async (saleData) => {
    try {
      // Read the queue from storage instead of the in-memory state: two offline sales created
      // in the same session must accumulate, not overwrite each other.
      const current = await getDataStorage('saleStorage');
      const updatedSales = [...current, saleData];
      await saveDataStorage(updatedSales, 'saleStorage');
      setSales(updatedSales);
      setLastSyncFailed(false);
    } catch (e) {
      console.error('Error creating sale:', e);
      throw e;
    }
  };

  // Auto-sync loop: while queued sales exist, try again every SYNC_RETRY_MS. nextSyncAt is
  // exposed so the Sales screen can show the remaining time until the next attempt.
  useEffect(() => {
    if (sales.length === 0) {
      setNextSyncAt(null);
      setLastSyncFailed(false);
      return undefined;
    }

    if (syncing) {
      return undefined;
    }

    if (nextSyncAt === null) {
      setNextSyncAt(Date.now() + SYNC_RETRY_MS);
      return undefined;
    }

    const delay = Math.max(0, nextSyncAt - Date.now());
    syncTimerRef.current = setTimeout(() => {
      syncTimerRef.current = null;
      syncNow();
    }, delay);

    return () => {
      if (syncTimerRef.current) {
        clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
    };
  }, [sales.length, syncing, nextSyncAt, syncNow]);

  useEffect(() => {
    const getProduct = async () => {
      dispatch(setLoading({
        message: `Actualizando productos`
      }))
      apiClient.get('/product')
        .then(r => {
          saveDataStorage(r.data, 'productStorage')
          dispatch(clearLoading())
        })
        .catch(e => {
          console.log('error get product', e); dispatch(clearLoading())
          dispatch(setAlert({
            message: `${e.response?.data || 'Ocurrio un error'}`,
            type: 'error'
          }))
        })
    }

    if (offline) {
      getProduct()
    }
  }, [offline])

  useEffect(() => {
    const checkSalesStorage = async () => {
      const saleStorageData = await AsyncStorage.getItem('saleStorage');
      if (saleStorageData && sales.length === 0) {
        const parsedSales = JSON.parse(saleStorageData);
        setSales(parsedSales);
      }
    };

    checkSalesStorage();

    return () => {
    }
  }, []);

  // Este useEffect solo carga el valor inicial desde el storage al inicio
  /* useEffect(() => {
    const initializeOfflineState = async () => {
      try {
        // Solo leemos y configuramos el valor inicial una vez
        const storedValue = await AsyncStorage.getItem('offlineStorage');

        if (storedValue !== offline) {
          setOffline(storedValue);
        }
      } catch (e) {
        console.error('Error al inicializar el modo offline:', e);
        dispatch(setAlert({
          message: 'Ocurrió un error al inicializar el modo offline, por favor reinicie la aplicación',
          type: 'error'
        }));
      }
    };

    initializeOfflineState();
  }, []); */

  const isOffline = () => offline

  const valueContext = {
    setModeOffline,
    createSale,
    sales,
    offline,
    syncing,
    nextSyncAt,
    lastSyncFailed,
    syncNow,
    isOffline,
    deleteSales: () => setSales(prevData => [])
  };

  return (
    <OfflineContext.Provider value={valueContext}>
      {children}
    </OfflineContext.Provider>
  );
};
