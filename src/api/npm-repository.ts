import { PulpAPI } from './pulp';
import { type LastSyncType } from './response-types/remote';

export interface NpmRepositoryType {
  description: string;
  last_sync_task?: LastSyncType;
  latest_version_href?: string;
  name: string;
  pulp_created?: string;
  pulp_href?: string;
  pulp_labels?: Record<string, string>;
  remote?: string;
  retain_repo_versions: number;
  selected_remotes?: string[];

  my_permissions?: string[];
}

const base = new PulpAPI();

export const NpmRepositoryAPI = {
  create: (data) => base.http.post(`repositories/npm/npm/`, data),

  delete: (id) => base.http.delete(`repositories/npm/npm/${id}/`),

  list: (params?) => base.list(`repositories/npm/npm/`, params),

  listVersions: (id: string, params?) =>
    base.list(`repositories/npm/npm/${id}/versions/`, params),

  sync: (id: string, body = {}) =>
    base.http.post(`repositories/npm/npm/${id}/sync/`, body),

  partialUpdate: (id, data) => base.http.patch(`repositories/npm/npm/${id}/`, data),

  update: (id, data) => base.http.put(`repositories/npm/npm/${id}/`, data),
};
