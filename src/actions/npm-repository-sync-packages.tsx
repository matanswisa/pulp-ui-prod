import { msg, t } from '@lingui/core/macro';
import {
  Button,
  Checkbox,
  Form,
  FormGroup,
  Modal,
  TextArea,
  TextInput,
} from '@patternfly/react-core';
import { useMemo, useState } from 'react';
import { NpmRemoteAPI, NpmRepositoryAPI } from 'src/api';
import { FormFieldHelper, Spinner } from 'src/components';
import {
  getNpmRepositoryRemotes,
  parsePulpIDFromURL,
  setNpmRepositoryRemotes,
  taskAlert,
} from 'src/utilities';
import { Action } from './action';

interface SyncPackagesModalProps {
  addAlert: (alert) => void;
  closeAction: () => void;
  item: {
    name: string;
    pulp_href: string;
    remote?: string | null;
    pulp_labels?: Record<string, string>;
  };
  query: () => void;
}

interface EnsureRemoteResult {
  name: string;
  pulp_href: string;
  url: string;
}

const PACKAGE_PATTERN =
  /^(@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/i;

const splitPackageList = (value: string) =>
  Array.from(
    new Set(
      value
        .split(/[\s,]+/g)
        .map((token) => token.trim())
        .filter(Boolean),
    ),
  );

const remoteNameForPackage = (packageName: string) => {
  const normalized = packageName
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

  return `npm-auto-${normalized}`.slice(0, 180);
};

const makeRemoteUrl = (base: string, packageName: string) =>
  `${base.replace(/\/+$/, '')}/${packageName.replace(/^\/+/, '')}`;

async function ensureRemote(
  packageName: string,
  registryBase: string,
): Promise<EnsureRemoteResult> {
  const remoteUrl = makeRemoteUrl(registryBase, packageName);
  const existing = await NpmRemoteAPI.list({
    url: remoteUrl,
    page_size: 1,
  });

  if (existing.data.results.length) {
    const remote = existing.data.results[0];
    return {
      name: remote.name,
      pulp_href: remote.pulp_href,
      url: remote.url,
    };
  }

  const baseName = remoteNameForPackage(packageName);
  const createWithName = (name: string) =>
    NpmRemoteAPI.create({
      name,
      url: remoteUrl,
    });

  try {
    const created = await createWithName(baseName);
    return {
      name: created.data.name,
      pulp_href: created.data.pulp_href,
      url: created.data.url,
    };
  } catch (error) {
    const alreadyExists =
      [400, 409].includes(error?.response?.status) &&
      JSON.stringify(error?.response?.data || '')
        .toLowerCase()
        .includes('exist');

    if (!alreadyExists) {
      throw error;
    }

    const fallbackName = `${baseName}-${Math.floor(Math.random() * 100000)}`;
    const created = await createWithName(fallbackName);
    return {
      name: created.data.name,
      pulp_href: created.data.pulp_href,
      url: created.data.url,
    };
  }
}

const SyncPackagesModal = ({
  addAlert,
  closeAction,
  item,
  query,
}: SyncPackagesModalProps) => {
  const [pending, setPending] = useState(false);
  const [packagesInput, setPackagesInput] = useState('');
  const [registryBase, setRegistryBase] = useState('https://registry.npmjs.org');
  const [persistOnRepository, setPersistOnRepository] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const parsedPackages = useMemo(
    () => splitPackageList(packagesInput),
    [packagesInput],
  );

  const invalidPackages = useMemo(
    () => parsedPackages.filter((pkg) => !PACKAGE_PATTERN.test(pkg)),
    [parsedPackages],
  );

  const startSync = async () => {
    setError(null);

    if (!parsedPackages.length) {
      setError(t`Please enter at least one package.`);
      return;
    }

    if (invalidPackages.length) {
      setError(
        t`Invalid package names: ${invalidPackages.slice(0, 5).join(', ')}`,
      );
      return;
    }

    if (!/^https?:\/\//i.test(registryBase.trim())) {
      setError(t`Registry URL must start with http:// or https://`);
      return;
    }

    setPending(true);
    const repoId = parsePulpIDFromURL(item.pulp_href);

    try {
      const remotes: EnsureRemoteResult[] = [];
      for (const packageName of parsedPackages) {
        // Run sequentially to avoid overloading server and simplify error handling.
        const remote = await ensureRemote(packageName, registryBase);
        remotes.push(remote);
      }

      const remoteHrefs = remotes.map((r) => r.pulp_href);

      if (persistOnRepository) {
        const mergedRemotes = Array.from(
          new Set([
            ...getNpmRepositoryRemotes(item),
            ...remoteHrefs,
          ]),
        );
        const nextRemote = item.remote || mergedRemotes[0] || null;
        const nextLabels = setNpmRepositoryRemotes(
          item.pulp_labels || {},
          mergedRemotes,
        );

        await NpmRepositoryAPI.partialUpdate(repoId, {
          remote: nextRemote,
          pulp_labels: nextLabels,
        });
      }

      for (const remoteHref of remoteHrefs) {
        const syncResponse = await NpmRepositoryAPI.sync(repoId, {
          remote: remoteHref,
        });
        addAlert(taskAlert(syncResponse.data.task, t`Sync task started.`));
      }

      addAlert({
        id: 'npm-sync-packages-started',
        title: t`Started sync for ${parsedPackages.length} package(s).`,
        description: parsedPackages.join(', '),
        variant: 'success',
      });

      query();
      closeAction();
    } catch (e) {
      const detail =
        e?.response?.data?.detail ||
        e?.response?.data?.non_field_errors?.[0] ||
        e?.message ||
        t`Unknown error`;
      setError(String(detail));
    } finally {
      setPending(false);
    }
  };

  return (
    <Modal
      actions={[
        <Button
          key='sync'
          onClick={startSync}
          variant='primary'
          isDisabled={pending}
        >
          {t`Create remotes & sync`}
          {pending ? <Spinner size='sm' /> : null}
        </Button>,
        <Button
          key='close'
          onClick={closeAction}
          variant='link'
          isDisabled={pending}
        >
          {t`Close`}
        </Button>,
      ]}
      isOpen
      onClose={pending ? undefined : closeAction}
      title={t`Sync packages into "${item.name}"`}
      variant='medium'
    >
      <Form>
        <FormGroup
          fieldId='registry-base'
          label={t`Registry base URL`}
        >
          <TextInput
            id='registry-base'
            value={registryBase}
            onChange={(_event, value) => setRegistryBase(value)}
            isDisabled={pending}
          />
          <FormFieldHelper>
            {t`Each package remote will be created as <base>/<package>.`}
          </FormFieldHelper>
        </FormGroup>

        <FormGroup
          fieldId='package-list'
          label={t`Packages`}
        >
          <TextArea
            id='package-list'
            value={packagesInput}
            onChange={(_event, value) => setPackagesInput(value)}
            rows={8}
            isDisabled={pending}
          />
          <FormFieldHelper>
            {t`Use comma or newline separated package names (e.g. react, react-dom, axios).`}
          </FormFieldHelper>
        </FormGroup>

        <FormGroup fieldId='persist-remotes'>
          <Checkbox
            id='persist-remotes'
            isChecked={persistOnRepository}
            label={t`Persist these remotes on repository`}
            onChange={(_event, value) => setPersistOnRepository(value)}
            isDisabled={pending}
          />
        </FormGroup>

        {error ? (
          <div style={{ color: 'var(--pf-v5-global--danger-color--200)' }}>
            {error}
          </div>
        ) : null}
      </Form>
    </Modal>
  );
};

export const npmRepositorySyncPackagesAction = Action({
  title: msg`Sync packages`,
  modal: ({ addAlert, query, setState, state }) =>
    state.syncPackagesModalOpen ? (
      <SyncPackagesModal
        addAlert={addAlert}
        closeAction={() => setState({ syncPackagesModalOpen: null })}
        item={state.syncPackagesModalOpen}
        query={query}
      />
    ) : null,
  onClick: (item, { setState }) => setState({ syncPackagesModalOpen: item }),
  disabled: ({ last_sync_task }) => {
    if (
      last_sync_task &&
      ['running', 'waiting'].includes(last_sync_task.state)
    ) {
      return t`Sync task is already queued.`;
    }

    return null;
  },
});
