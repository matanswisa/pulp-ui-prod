import { PulpAPI } from '../api/pulp';

const base = new PulpAPI();

export interface RepoTriplet {
  distribution: string;
  component: string;
  architectures: string[];
}

interface MirrorAuth {
  username?: string;
  password?: string;
}

// strip trailing slashes on the mirror URL you pass as ?base=...
const normalizeBase = (u: string) => u.replace(/\/+$/, '');

const withAuth = (auth?: MirrorAuth) => ({
  ...(auth?.username ? { username: auth.username } : {}),
  ...(auth?.password ? { password: auth.password } : {}),
});

export async function getDistributions(
  repoUrl: string,
  auth?: MirrorAuth,
): Promise<string[]> {
  try {
    const res = await base.http.get(`mirror/distributions`, {
      params: { base: normalizeBase(repoUrl), ...withAuth(auth) },
      timeout: 15000,
    });
    const items = res?.data?.items;
    return Array.isArray(items) ? (items as string[]) : [];
  } catch (error) {
    console.error('Error fetching distributions from API:', error);
    throw error;
  }
}

export async function getComponents(
  repoUrl: string,
  distribution: string,
  auth?: MirrorAuth,
): Promise<string[]> {
  try {
    const res = await base.http.get(`mirror/components`, {
      params: { base: normalizeBase(repoUrl), distribution, ...withAuth(auth) },
      timeout: 15000,
    });
    const items = res?.data?.items;
    return Array.isArray(items) ? (items as string[]) : [];
  } catch (error) {
    console.error('Error fetching components from API:', error);
    throw error;
  }
}

export async function getArchitectures(
  repoUrl: string,
  distribution: string | string[],
  component: string,
  auth?: MirrorAuth,
): Promise<string[]> {
  try {
    const res = await base.http.get(`mirror/architectures`, {
      params: {
        base: normalizeBase(repoUrl),
        distribution,
        component,
        ...withAuth(auth),
      },
      timeout: 15000,
    });
    const items = res?.data?.items;
    return Array.isArray(items) ? (items as string[]) : [];
  } catch (error) {
    console.error('Error fetching architectures from API:', error);
    throw error;
  }
}

export interface GPGInfo {
  base?: string;
  distribution?: string;
  has_release_gpg: boolean;
  has_inrelease: boolean;
  is_signed: boolean;
  gpg_key_url?: string | null;
  gpg_key_id?: string | null;
  gpg_key_fingerprint?: string | null;
  gpg_key?: string | null;
  gpg_key_is_base64?: boolean;
  gpg_key_source?: string | null;
}

export async function getGPGInfo(
  repoUrl: string,
  distribution: string,
  auth?: MirrorAuth,
  opts: { load_key?: boolean } = {},
): Promise<GPGInfo> {
  const { load_key = true } = opts;
  const params = {
    base: normalizeBase(repoUrl),
    distribution,
    load_key,
    ...withAuth(auth),
  };

  try {
    const res = await base.http.get(`mirror/gpg`, {
      params,
      timeout: 15000,
    });
    return res?.data as GPGInfo;
  } catch (error) {
    // If key loading fails (keyserver down, blocked, etc), fall back to the
    // lightweight info-only call so the UI can still show key id/url.
    if (load_key) {
      try {
        const res = await base.http.get(`mirror/gpg`, {
          params: { ...params, load_key: false },
          timeout: 15000,
        });
        return res?.data as GPGInfo;
      } catch (fallbackError) {
        console.error('Error fetching GPG info from API:', fallbackError);
        throw fallbackError;
      }
    }

    console.error('Error fetching GPG info from API:', error);
    throw error;
  }
}
