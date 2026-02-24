import { PulpAPI } from './pulp';

const base = new PulpAPI();

export const PythonPublicationAPI = {
  create: (data) => base.http.post(`publications/python/pypi/`, data),

  delete: (id) => base.http.delete(`publications/python/pypi/${id}/`),

  get: (id) => base.http.get(`publications/python/pypi/${id}/`),

  list: (params?) => base.list(`publications/python/pypi/`, params),
};
