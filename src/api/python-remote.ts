import { PulpAPI } from './pulp';

export interface PythonRemoteType {
  ca_cert?: string;
  client_cert?: string;
  client_key?: string;
  download_concurrency?: number;
  excludes?: string[] | string;
  exclude_platforms?: string[] | string;
  headers?: Record<string, string>[];
  includes?: string[] | string;
  keep_latest_packages?: number | string;
  max_retries?: number;
  name: string;
  package_types?: string[] | string;
  password?: string;
  policy?: string;
  prereleases?: boolean;
  profile?: string;
  provenance?: boolean;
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

function smartUpdate(
  remote: PythonRemoteType,
  unmodifiedRemote: PythonRemoteType,
) {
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

export const PythonRemoteAPI = {
  create: (data) => base.http.post(`remotes/python/python/`, data),

  delete: (id) => base.http.delete(`remotes/python/python/${id}/`),

  get: (id) => base.http.get(`remotes/python/python/${id}/`),

  list: (params?) => base.list(`remotes/python/python/`, params),

  read: (id: string) => base.http.get(`remotes/python/python/${id}/`),

  smartUpdate: (id, newValue: PythonRemoteType, oldValue: PythonRemoteType) =>
    base.http.put(
      `remotes/python/python/${id}/`,
      smartUpdate(newValue, oldValue),
    ),
};
