export const NPM_SELECTED_REMOTES_LABEL = 'pulp_ui_npm_selected_remotes';

interface NpmRepositoryLike {
  remote?: string | null;
  pulp_labels?: Record<string, string>;
}

const normalizeRemoteHrefs = (remoteHrefs: (string | null | undefined)[]) =>
  Array.from(new Set(remoteHrefs.filter(Boolean).map((href) => href.trim())));

const parseSelectedRemotesLabel = (value?: string) =>
  normalizeRemoteHrefs((value || '').split(',').map((href) => href.trim()));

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

  if (selectedRemotes.length) {
    nextLabels[NPM_SELECTED_REMOTES_LABEL] = selectedRemotes.join(',');
  } else {
    delete nextLabels[NPM_SELECTED_REMOTES_LABEL];
  }

  return nextLabels;
};
