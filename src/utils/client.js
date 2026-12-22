import axios from "axios";
import { store } from '../redux/store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { setAlert } from '../redux/alertSlice';
import { clearLoading } from '../redux/loadingSlice';
import { clearUser } from '../redux/userSlice';
import { clearStorage } from '../hooks/useLocalStorage';
import { navigationRef } from '../navigation/navigationRef';
import { isSessionInvalidatedResponse } from './sessionExpiry';
import { createDevOfflineError, isDevOffline } from './devOffline';

const DB_HOST = Constants.expoConfig?.extra?.DB_HOST;

// [debug] Muestra a qué API apunta la app (solo en desarrollo)
if (__DEV__) {
  console.log('[api] DB_HOST:', DB_HOST);
}

const apiClient = axios.create({
  baseURL: DB_HOST,
  timeout: 7000
});

// El token embebido en el login vence (JWT_EXPIRES_IN en la API). Cuando eso pasa
// hay que limpiar la sesión local y volver a Login; si no, la app queda autenticada
// en pantalla pero con todas las requests fallando.
let isHandlingExpiredSession = false;

const handleExpiredSession = async () => {
  if (isHandlingExpiredSession) return;
  isHandlingExpiredSession = true;

  try {
    await clearStorage('user');
    store.dispatch(clearUser());
    store.dispatch(clearLoading());
    store.dispatch(setAlert({
      message: 'Tu sesión expiró. Inicia sesión nuevamente.',
      type: 'error'
    }));

    if (navigationRef.isReady()) {
      navigationRef.resetRoot({ index: 0, routes: [{ name: 'Login' }] });
    }
  } catch (error) {
    console.error('Error clearing expired session:', error);
  } finally {
    setTimeout(() => {
      isHandlingExpiredSession = false;
    }, 1000);
  }
};

// Function to get token from Redux or AsyncStorage
const getToken = async () => {
  try {
    // Get token from Redux state
    const state = store.getState();
    const reduxToken = state.user.token;

    if (reduxToken) {
      return reduxToken;
    }

    // Fallback to AsyncStorage if no token in Redux
    const userStr = await AsyncStorage.getItem('user');
    if (userStr) {
      const user = JSON.parse(userStr);
      return user.token;
    }
    return null;
  } catch (error) {
    console.error('Error getting token:', error);
    return null;
  }
};

// Add request interceptor to add token to all requests
apiClient.interceptors.request.use(
  async (config) => {
    // Dev-only offline simulation: fail every request as if there were no network.
    if (isDevOffline()) {
      if (__DEV__) {
        console.log(`[api] (dev offline) ${String(config.method || 'get').toUpperCase()} ${config.baseURL || ''}${config.url || ''} blocked`);
      }
      return Promise.reject(createDevOfflineError(config));
    }
    const token = await getToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    // [debug] URL completa de cada request (solo en desarrollo)
    if (__DEV__) {
      console.log(`[api] ${String(config.method || 'get').toUpperCase()} ${config.baseURL || ''}${config.url || ''}`);
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Un 401 (o un 403 de token inválido) significa que la sesión ya no es válida:
// limpiar credenciales y volver a Login antes de dejar que el error siga su curso.
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (isSessionInvalidatedResponse(error)) {
      handleExpiredSession();
    }
    return Promise.reject(error);
  }
);

export default apiClient;