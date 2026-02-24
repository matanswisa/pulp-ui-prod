import { PulpAPI } from './pulp';

const base = new PulpAPI();

export const PythonDistributionAPI = {
  create: (data) => base.http.post(`distributions/python/pypi/`, data),

  delete: (id) => base.http.delete(`distributions/python/pypi/${id}/`),

  get: (id) => base.http.get(`distributions/python/pypi/${id}/`),

  list: (params?) => base.list(`distributions/python/pypi/`, params),

  update: (id, data) =>
    base.http.patch(`distributions/python/pypi/${id}/`, data),

  url: (distro_data) => distro_data.base_url,
};
