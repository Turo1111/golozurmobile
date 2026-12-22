// Dev-only network switch. When enabled, every apiClient request is rejected with a
// network-style error and useInternetStatus reports offline, so offline flows (cached
// products/clients, queued sales, blocked delivery/payment) can be tested without stopping
// the API server or turning off Wi-Fi.
//
// Production builds never activate it: every entry point is guarded by __DEV__.

let offline = false;
const listeners = new Set();

export const isDevOffline = () => (__DEV__ ? offline : false);

export const subscribeDevOffline = (listener) => {
  if (!__DEV__ || typeof listener !== 'function') return () => {};
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const setDevOffline = (value) => {
  if (!__DEV__) return;
  const next = Boolean(value);
  if (next === offline) return;
  offline = next;
  listeners.forEach((listener) => {
    try {
      listener(offline);
    } catch (error) {
      console.error('[devOffline] listener', error);
    }
  });
};

export const toggleDevOffline = () => {
  if (!__DEV__) return false;
  setDevOffline(!offline);
  return offline;
};

// Error shaped like an axios network failure (no `response`): callers take the same
// "could not reach the server" branch they take when the API is actually unreachable.
export const createDevOfflineError = (config) => {
  const error = new Error('Network Error (dev offline)');
  error.isAxiosError = true;
  error.config = config;
  error.code = 'ERR_NETWORK';
  error.devOffline = true;
  return error;
};

// Console helpers for manual/automated dev testing.
if (__DEV__ && typeof window !== 'undefined') {
  window.__devOffline = {
    enable: () => setDevOffline(true),
    disable: () => setDevOffline(false),
    toggle: () => toggleDevOffline(),
    isEnabled: () => isDevOffline()
  };
}
