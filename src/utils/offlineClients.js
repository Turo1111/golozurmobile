import AsyncStorage from '@react-native-async-storage/async-storage';

// Offline cache for the client picker, mirroring productStorage for products.
// SelectClient reads it when there is no connection, and every successful server fetch
// refreshes it, so a sale can still be started offline with a linked client.
//
// Stored as the plain array returned by POST /client/search (fields: _id, nombreCompleto,
// telefonoActivo, telefonos, address, localidad, departamento).

export const CLIENTS_STORAGE_KEY = 'clientStorage';

const normalizeList = (value) => (Array.isArray(value) ? value : []);

export const readCachedClients = async () => {
  try {
    const raw = await AsyncStorage.getItem(CLIENTS_STORAGE_KEY);
    if (!raw) return [];
    return normalizeList(JSON.parse(raw));
  } catch (error) {
    console.error('[offlineClients] read', error);
    return [];
  }
};

export const writeCachedClients = async (clients) => {
  try {
    await AsyncStorage.setItem(CLIENTS_STORAGE_KEY, JSON.stringify(normalizeList(clients)));
  } catch (error) {
    console.error('[offlineClients] write', error);
  }
};

// Merges fresh server rows into the cached list by _id, so a filtered search response never
// wipes clients that were not part of that response.
export const mergeCachedClients = async (incoming) => {
  const next = normalizeList(incoming);
  const current = await readCachedClients();
  const byId = new Map();

  current.forEach((client) => {
    if (client && client._id) byId.set(String(client._id), client);
  });
  next.forEach((client) => {
    if (client && client._id) byId.set(String(client._id), client);
  });

  const merged = Array.from(byId.values()).sort((a, b) =>
    String(a.nombreCompleto ?? '').localeCompare(String(b.nombreCompleto ?? ''))
  );
  await writeCachedClients(merged);
  return merged;
};

export const filterCachedClients = (clients, term) => {
  const query = String(term ?? '').trim().toLowerCase();
  const list = normalizeList(clients);
  if (query === '') return list;
  return list.filter((client) =>
    String(client?.nombreCompleto ?? '').toLowerCase().includes(query)
  );
};
