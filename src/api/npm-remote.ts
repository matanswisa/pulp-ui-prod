import { PulpAPI } from './pulp';

export interface NpmRemoteType {
  ca_cert?: string;
  client_cert?: string;
  client_key?: string;
  download_concurrency?: number;
  headers?: Record<string, string>[];
  max_retries?: number;
  name: string;
  password?: string;
  policy?: string;
  proxy_password?: string;
  proxy_url?: string;
  proxy_username?: string;
  pulp_href?: string;
  pulp_labels?: Record<string, string>;
  rate_limit?: number;
  tls_validation?: boolean;
  url: string;
  username?: string;

  hidden_fields: {
    is_set: boolean;
    name: string;
  }[];

  my_permissions?: string[];
}

function smartUpdate(remote: NpmRemoteType, unmodifiedRemote: NpmRemoteType) {
  for (const field of Object.keys(remote)) {
    if (remote[field] === '') {
      remote[field] = null;
    }

    if (remote[field] === null && unmodifiedRemote[field] === null) {
      delete remote[field];
    }
  }

  return remote;
}

const base = new PulpAPI();

export const NpmRemoteAPI = {
  create: (data) => base.http.post(`remotes/npm/npm/`, data),

  delete: (id) => base.http.delete(`remotes/npm/npm/${id}/`),

  get: (id) => base.http.get(`remotes/npm/npm/${id}/`),

  list: (params?) => base.list(`remotes/npm/npm/`, params),

  read: (id: string) => base.http.get(`remotes/npm/npm/${id}/`),

  smartUpdate: (id, newValue: NpmRemoteType, oldValue: NpmRemoteType) =>
    base.http.put(`remotes/npm/npm/${id}/`, smartUpdate(newValue, oldValue)),
};
