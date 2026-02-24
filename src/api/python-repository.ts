import { PulpAPI } from './pulp';
import { type LastSyncType } from './response-types/remote';

export interface PythonRepositoryType {
  autopublish?: boolean;
  description: string;
  last_sync_task?: LastSyncType;
  latest_version_href?: string;
  name: string;
  pulp_created?: string;
  pulp_href?: string;
  pulp_labels?: Record<string, string>;
  remote?: string;
  retain_repo_versions: number;

  my_permissions?: string[];
}

const base = new PulpAPI();

export const PythonRepositoryAPI = {
  create: (data) => base.http.post(`repositories/python/python/`, data),

  delete: (id) => base.http.delete(`repositories/python/python/${id}/`),

  list: (params?) => base.list(`repositories/python/python/`, params),

  listVersions: (id: string, params?) =>
    base.list(`repositories/python/python/${id}/versions/`, params),

  sync: (id: string, body = {}) =>
    base.http.post(`repositories/python/python/${id}/sync/`, body),

  update: (id, data) =>
    base.http.put(`repositories/python/python/${id}/`, data),
};
