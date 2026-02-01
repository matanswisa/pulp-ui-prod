import { PulpAPI } from './pulp';

const base = new PulpAPI();

export const DebianPublicationAPI = {
  create: (data) => base.http.post(`publications/deb/apt/`, data),

  delete: (id) => base.http.delete(`publications/deb/apt/${id}/`),

  list: (params?) => base.list(`publications/deb/apt/`, params),

  get: (id) => base.http.get(`publications/deb/apt/${id}/`),
};
