export const NPM_SELECTED_REMOTES_LABEL = 'pulp_ui_npm_selected_remotes';
const NPM_REMOTE_HREF_PREFIX = '/pulp/api/v3/remotes/npm/npm/';
const LABEL_SEPARATOR = '.';

interface NpmRepositoryLike {
  remote?: string | null;
  pulp_labels?: Record<string, string>;
}

const parseRemoteId = (value?: string | null) => {
  const normalized = (value || '').trim();
  if (!normalized) {
    return null;
  }

  // Already an ID.
  if (/^[A-Za-z0-9-]+$/.test(normalized)) {
    return normalized;
  }

  // Full or relative href.
  const match = normalized.match(/\/remotes\/npm\/npm\/([^/]+)\/?$/);
  return match?.[1] || null;
};

const idToRemoteHref = (id: string) => `${NPM_REMOTE_HREF_PREFIX}${id}/`;

const normalizeRemoteHrefs = (remoteHrefs: (string | null | undefined)[]) => {
  const ids = Array.from(
    new Set(
      remoteHrefs
        .map((href) => parseRemoteId(href))
        .filter((id): id is string => !!id),
    ),
  );
  return ids.map(idToRemoteHref);
};

const parseSelectedRemotesLabel = (value?: string) => {
  const raw = (value || '').trim();
  if (!raw) {
    return [];
  }

  // Backward-compat for old format (raw hrefs joined by comma).
  if (
    raw.includes(',') ||
    raw.startsWith('http://') ||
    raw.startsWith('https://') ||
    raw.includes('/remotes/npm/npm/')
  ) {
    return normalizeRemoteHrefs(raw.split(',').map((token) => token.trim()));
  }

  // New compact format: IDs joined by dot.
  return normalizeRemoteHrefs(raw.split(LABEL_SEPARATOR));
};

export const getNpmRepositoryRemotes = (repository: NpmRepositoryLike) =>
  normalizeRemoteHrefs([
    repository?.remote || null,
    ...parseSelectedRemotesLabel(
      repository?.pulp_labels?.[NPM_SELECTED_REMOTES_LABEL],
    ),
  ]);

export const setNpmRepositoryRemotes = (
  labels: Record<string, string> = {},
  remotes: (string | null | undefined)[],
) => {
  const nextLabels = { ...labels };
  const selectedRemotes = normalizeRemoteHrefs(remotes);
  const selectedRemoteIds = selectedRemotes
    .map((href) => parseRemoteId(href))
    .filter((id): id is string => !!id);

  if (selectedRemoteIds.length) {
    nextLabels[NPM_SELECTED_REMOTES_LABEL] =
      selectedRemoteIds.join(LABEL_SEPARATOR);
  } else {
    delete nextLabels[NPM_SELECTED_REMOTES_LABEL];
  }

  return nextLabels;
};
