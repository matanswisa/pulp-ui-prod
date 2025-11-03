import { PulpAPI } from '../api/pulp';

const base = new PulpAPI();

export interface RepoTriplet {
  distribution: string;
  component: string;
  architectures: string[];
};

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
