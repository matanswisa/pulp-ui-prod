import { PulpAPI } from './pulp';

const base = new PulpAPI();

export const DebianDistributionAPI = {
  create: (data) => base.http.post(`distributions/deb/apt/`, data),

  delete: (id) => base.http.delete(`distributions/deb/apt/${id}/`),

  list: (params?) => base.list(`distributions/deb/apt/`, params),

  get: (id) => base.http.get(`distributions/deb/apt/${id}/`),

  update: (id, data) => base.http.patch(`distributions/deb/apt/${id}/`, data),

  url: (distro_data) => distro_data.client_url,
};
