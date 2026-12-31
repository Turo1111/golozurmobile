import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import io from 'socket.io-client';
import Constants from 'expo-constants';
import { createCatalogClient } from '../utils/catalogClient';
import { getApiErrorMessage } from '../utils/duplicateAlert';

const DB_HOST = Constants.expoConfig?.extra?.DB_HOST;

const sameId = (a, b) => String(a ?? '') === String(b ?? '');

/**
 * Loads one catalog for CatalogSelect.
 * - `client` can be injected (preview/tests); otherwise the shared API client is used.
 * - Realtime listens once per mount/path instead of reconnecting on every data change.
 */
export default function useCatalogOptions({ path, client, realtime = true }) {
  const fallbackClient = useMemo(() => createCatalogClient(path), [path]);
  const activeClient = client || fallbackClient;
  const clientRef = useRef(activeClient);
  clientRef.current = activeClient;

  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const requestRef = useRef(0);

  const load = useCallback(async () => {
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    setLoading(true);
    setError('');
    try {
      const list = await clientRef.current.list();
      if (requestId !== requestRef.current) return;
      setData(Array.isArray(list) ? list : []);
    } catch (e) {
      if (requestId !== requestRef.current) return;
      setError(getApiErrorMessage(e, 'No pudimos cargar las opciones.'));
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, []);

  const upsert = useCallback((item) => {
    if (!item || item._id === undefined || item._id === null) return;
    setData((previous) => {
      const index = previous.findIndex((entry) => sameId(entry._id, item._id));
      if (index === -1) return [...previous, item];
      const next = [...previous];
      next[index] = { ...previous[index], ...item };
      return next;
    });
  }, []);

  useEffect(() => {
    if (!realtime || !DB_HOST) return undefined;
    const socket = io(DB_HOST);
    socket.on(`${path}`, (payload) => {
      const item = payload?.data ?? (payload && payload._id !== undefined ? payload : null);
      if (item && item._id !== undefined && item._id !== null) upsert(item);
    });
    return () => {
      socket.disconnect();
    };
  }, [path, realtime, upsert]);

  return { data, loading, error, load, upsert, client: activeClient };
}
