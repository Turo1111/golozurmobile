import apiClient from './client';

/**
 * Catalog adapter used by CatalogSelect. The shared apiClient already injects
 * the bearer token, so components must not duplicate auth headers.
 */
export function createCatalogClient(path) {
  return {
    list: () =>
      apiClient.get(`/${path}`).then((response) =>
        Array.isArray(response.data) ? response.data : []
      ),
    create: (descripcion, allowDuplicate = false) => {
      const payload = allowDuplicate
        ? { descripcion, allowDuplicate: true }
        : { descripcion };
      return apiClient.post(`/${path}`, payload).then((response) => response.data);
    },
    rename: (id, descripcion, allowDuplicate = false) => {
      const payload = allowDuplicate
        ? { _id: id, descripcion, allowDuplicate: true }
        : { _id: id, descripcion };
      return apiClient
        .patch(`/${path}/${id}`, payload)
        .then((response) => response.data);
    },
  };
}
