import { t } from '@lingui/core/macro';
import { Td, Tr } from '@patternfly/react-table';
import { DebianDistributionAPI, type DebianRepositoryType, type DebianRemoteType } from 'src/api';
import { ClipboardCopy, DateComponent, DetailList } from 'src/components';
import { getRepoURL } from 'src/utilities';

interface TabProps {
  item: DebianRepositoryType & { remote?: DebianRemoteType };
  actionContext: {
    addAlert: (alert) => void;
    state: { params };
    hasPermission;
  };
}

interface Distribution {
  base_path: string;
  client_url: string;
  content_guard: string;
  name: string;
  pulp_created: string;
  pulp_href: string;
  pulp_labels: Record<string, string>;
  repository: string;
  repository_version: string;
}

export const DistributionsTab = ({
  item: repository,
  actionContext: { addAlert, hasPermission },
}: TabProps) => {
  const query = ({ params } = { params: null }) => {
    const newParams = { ...params };
    newParams.ordering = newParams.sort;
    delete newParams.sort;

    // Query by name since distributions created via Publish have the same name as the repository
    // This also finds publication-based distributions (not just repository-based)
    return DebianDistributionAPI.list({
      name: repository.name,
      ...newParams,
    });
  };

  // Get distribution and component from the remote (if available)
  const remoteDistribution = repository.remote?.distributions || '<distribution>';
  const remoteComponent = repository.remote?.components || '<component>';
  const aptTrustOption = repository.signing_service
    ? '[signed-by=/etc/apt/keyrings/pulp-repo-signing.gpg]'
    : '[trusted=yes]';
  const bootstrapScriptURL = `${window.location.origin}/scripts/pulp-apt-bootstrap.sh`;
  const autoKeyURL = `${window.location.origin}/scripts/pulp-repo-signing.asc`;
  const autoFingerprintURL = `${window.location.origin}/scripts/pulp-repo-signing.fingerprint`;
  const signingServiceURL = repository.signing_service
    ? repository.signing_service.startsWith('/')
      ? `${window.location.origin}${repository.signing_service}`
      : repository.signing_service
    : null;

  const debLine = (base_path) =>
    `deb ${aptTrustOption} ${getRepoURL(base_path)} ${remoteDistribution} ${remoteComponent}`;

  const cliConfig = (base_path) =>
    [
      '# Add to /etc/apt/sources.list.d/pulp.list',
      '# Manual APT source setup (bootstrap script not required here).',
      '# If you downloaded script manually, run: chmod +x ./pulp-apt-bootstrap.sh',
      debLine(base_path),
    ].join('\n');

  const bootstrapConfig = (base_path) => {
    if (!signingServiceURL) {
      return [
        '# Bootstrap script requires a signing service.',
        '# Configure repository signing service first.',
      ].join('\n');
    }

    return [
      '# One-command client setup (requires sudo)',
      '# This command streams script to bash (no chmod required).',
      '# If you downloaded file manually: chmod +x ./pulp-apt-bootstrap.sh',
      `# Key is auto-fetched from: ${autoKeyURL}`,
      `# Fingerprint source: ${autoFingerprintURL}`,
      `curl -fsSL ${bootstrapScriptURL} | sudo bash -s -- \\`,
      `  --deb-line "${debLine(base_path)}"`,
    ].join('\n');
  };

  const renderTableRow = (
    item: Distribution,
    index: number,
    _actionContext,
  ) => {
    const { name, base_path, pulp_created } = item;

    return (
      <Tr key={index}>
        <Td>{name}</Td>
        <Td>{base_path}</Td>
        <Td>
          <DateComponent date={pulp_created} />
        </Td>
        <Td>
          <ClipboardCopy isCode isReadOnly variant={'expansion'} key={index}>
            {cliConfig(base_path)}
          </ClipboardCopy>
          <div style={{ marginTop: '0.5rem' }}>
            <a href={bootstrapScriptURL} download='pulp-apt-bootstrap.sh'>
              Download bootstrap script
            </a>
          </div>
          <div style={{ marginTop: '0.5rem' }}>
            <ClipboardCopy isCode isReadOnly variant={'expansion'}>
              {bootstrapConfig(base_path)}
            </ClipboardCopy>
          </div>
        </Td>
      </Tr>
    );
  };

  return (
    <DetailList<Distribution>
      actionContext={{
        addAlert,
        query,
        hasPermission,
        hasObjectPermission: (p: string): boolean =>
          repository?.my_permissions?.includes?.(p),
      }}
      defaultPageSize={10}
      defaultSort={'name'}
      errorTitle={t`Distributions could not be displayed.`}
      filterConfig={[
        {
          id: 'name__icontains',
          title: t`Name`,
        },
        {
          id: 'base_path__icontains',
          title: t`Base path`,
        },
      ]}
      noDataDescription={t`You can edit this repository to create a distribution.`}
      noDataTitle={t`No distributions created`}
      query={query}
      renderTableRow={renderTableRow}
      sortHeaders={[
        {
          title: t`Name`,
          type: 'alpha',
          id: 'name',
        },
        {
          title: t`Base path`,
          type: 'alpha',
          id: 'base_path',
        },
        {
          title: t`Created`,
          type: 'alpha',
          id: 'pulp_created',
        },
        {
          title: t`APT configuration`,
          type: 'none',
          id: '',
        },
      ]}
      title={t`Distributions`}
    />
  );
};
