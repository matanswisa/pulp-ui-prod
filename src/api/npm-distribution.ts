import { PulpAPI } from './pulp';

const base = new PulpAPI();

export const NpmDistributionAPI = {
  create: (data) => base.http.post(`distributions/npm/npm/`, data),

  delete: (id) => base.http.delete(`distributions/npm/npm/${id}/`),

  get: (id) => base.http.get(`distributions/npm/npm/${id}/`),

  list: (params?) => base.list(`distributions/npm/npm/`, params),

  update: (id, data) => base.http.patch(`distributions/npm/npm/${id}/`, data),

  url: (distro_data) => distro_data.base_url,
};
