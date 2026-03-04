import { t } from '@lingui/core/macro';
import {
  ActionGroup,
  Button,
  Checkbox,
  Form,
  FormGroup,
  TextInput,
} from '@patternfly/react-core';
import { useEffect, useState } from 'react';
import {
  AnsibleRemoteAPI,
  type AnsibleRepositoryType,
  DebianRemoteAPI,
  FileRemoteAPI,
  NpmRemoteAPI,
  PythonRemoteAPI,
  SigningServiceAPI,
  type SigningServiceType,
} from '../api';
import {
  FormFieldHelper,
  HelpButton,
  LazyDistributions,
  PulpLabels,
  Spinner,
  Typeahead,
} from '../components';
import {
  type ErrorMessagesType,
  errorMessage,
  pluginRepositoryBasePath,
} from '../utilities';

interface IProps {
  allowEditName: boolean;
  errorMessages: ErrorMessagesType;
  onCancel: () => void;
  onSave: ({ createDistribution }) => void;
  plugin: 'ansible' | 'file' | 'rpm' | 'debian' | 'python' | 'npm';
  repository: AnsibleRepositoryType;
  updateRepository: (r) => void;
}

export const RepositoryForm = ({
  allowEditName,
  errorMessages,
  onCancel,
  onSave,
  plugin,
  repository,
  updateRepository,
}: IProps) => {
  const requiredFields = [];
  const disabledFields = allowEditName ? [] : ['name'];

  const formGroup = (fieldName, label, helperText, children) => (
    <FormGroup
      key={fieldName}
      fieldId={fieldName}
      label={
        helperText ? (
          <>
            {label} <HelpButton content={helperText} />
          </>
        ) : (
          label
        )
      }
      isRequired={requiredFields.includes(fieldName)}
    >
      {children}
      <FormFieldHelper
        variant={fieldName in errorMessages ? 'error' : 'default'}
      >
        {errorMessages[fieldName]}
      </FormFieldHelper>
    </FormGroup>
  );
  const inputField = (fieldName, label, helperText, props) =>
    formGroup(
      fieldName,
      label,
      helperText,
      <TextInput
        validated={fieldName in errorMessages ? 'error' : 'default'}
        isRequired={requiredFields.includes(fieldName)}
        isDisabled={disabledFields.includes(fieldName)}
        id={fieldName}
        value={repository[fieldName] || ''}
        onChange={(_event, value) =>
          updateRepository({ ...repository, [fieldName]: value })
        }
        {...props}
      />,
    );
  const stringField = (fieldName, label, helperText?) =>
    inputField(fieldName, label, helperText, { type: 'text' });
  const numericField = (fieldName, label, helperText?) =>
    inputField(fieldName, label, helperText, { type: 'number' });

  const isValid = !requiredFields.find((field) => !repository[field]);

  const [createDistribution, setCreateDistribution] = useState(true);
  const [disabledDistribution, setDisabledDistribution] = useState(false);
  const onDistributionsLoad = (distroBasePath) => {
    if (distroBasePath) {
      setCreateDistribution(false);
      setDisabledDistribution(true);
    } else {
      setCreateDistribution(true);
      setDisabledDistribution(false);
    }
  };

  const [remotes, setRemotes] = useState(null);
  const [remotesError, setRemotesError] = useState(null);
  const loadRemotes = (name?) => {
    setRemotesError(null);
    (plugin === 'ansible'
      ? AnsibleRemoteAPI.list({ ...(name ? { name__icontains: name } : {}) })
      : plugin === 'file'
        ? FileRemoteAPI.list({ ...(name ? { name__icontains: name } : {}) })
        : plugin === 'debian'
          ? DebianRemoteAPI.list({ ...(name ? { name__icontains: name } : {}) })
          : plugin === 'python'
            ? PythonRemoteAPI.list({
                ...(name ? { name__icontains: name } : {}),
              })
            : plugin === 'npm'
              ? NpmRemoteAPI.list({
                  ...(name ? { name__icontains: name } : {}),
                })
            : Promise.reject(plugin)
    )
      .then(({ data }) =>
        setRemotes(data.results.map((r) => ({ ...r, id: r.pulp_href }))),
      )
      .catch((e) => {
        const { status, statusText } = e.response;
        setRemotes([]);
        setRemotesError(errorMessage(status, statusText));
      });
  };

  useEffect(() => loadRemotes(), []);

  const [allSigningServices, setAllSigningServices] = useState<
    (SigningServiceType & { id: string })[] | null
  >(null);
  const [signingServices, setSigningServices] = useState<
    (SigningServiceType & { id: string })[] | null
  >(null);
  const [signingServicesError, setSigningServicesError] = useState<
    string | null
  >(null);
  const loadSigningServices = (filterText = '') => {
    if (plugin !== 'debian') {
      return;
    }

    setSigningServicesError(null);

    const filter = (filterText || '').toLowerCase();
    const applyFilter = (services) =>
      filter
        ? services.filter((s) => (s.name || '').toLowerCase().includes(filter))
        : services;

    if (allSigningServices) {
      setSigningServices(applyFilter(allSigningServices));
      return;
    }

    SigningServiceAPI.list({ page_size: 200, page: 1 })
      .then(({ data }) => {
        const services = (data?.results || []).map((s) => ({
          ...s,
          id: s.pulp_href,
        }));
        setAllSigningServices(services);
        setSigningServices(applyFilter(services));
      })
      .catch((e) => {
        const { status, statusText } = e?.response || {};
        setAllSigningServices([]);
        setSigningServices([]);
        setSigningServicesError(errorMessage(status, statusText));
      });
  };

  useEffect(() => {
    if (plugin === 'debian') {
      loadSigningServices('');
    }
  }, [plugin]);

  useEffect(() => {
    // create
    if (!repository || !repository.name) {
      onDistributionsLoad(null);
      return;
    }

    pluginRepositoryBasePath(plugin, repository.name, repository.pulp_href)
      .catch(() => null)
      .then(onDistributionsLoad);
  }, [repository?.pulp_href]);

  const selectedRemote = remotes?.find?.(
    ({ pulp_href }) => pulp_href === repository?.remote,
  );
  const selectedNpmRemoteHrefs =
    plugin === 'npm'
      ? Array.from(
          new Set(
            [
              ...((
                repository as unknown as {
                  selected_remotes?: string[];
                }
              )?.selected_remotes || []),
              repository?.remote,
            ].filter(Boolean),
          ),
        )
      : [];

  const selectedAdditionalNpmRemotes =
    plugin === 'npm'
      ? remotes?.filter(
          ({ pulp_href }) =>
            selectedNpmRemoteHrefs.includes(pulp_href) &&
            pulp_href !== repository?.remote,
        ) || []
      : [];

  const selectedSigningService = allSigningServices?.find?.(
    ({ pulp_href }) =>
      pulp_href ===
      (repository as unknown as { signing_service?: string | null })
        ?.signing_service,
  );

  return (
    <Form>
      {stringField('name', t`Name`)}
      {stringField('description', t`Description`)}
      {numericField(
        'retain_repo_versions',
        t`Retained number of versions`,
        t`In order to retain all versions, leave this field blank.`,
      )}

      {formGroup(
        'distributions',
        t`Distributions`,
        t`Content in repositories without a distribution will not be visible to clients for sync, download or search.`,
        <>
          <LazyDistributions
            plugin={plugin}
            emptyText={t`None`}
            repositoryHref={repository.pulp_href}
          />
          <br />
          <Checkbox
            isChecked={createDistribution}
            isDisabled={disabledDistribution}
            onChange={(_event, value) => setCreateDistribution(value)}
            label={t`Create a "${repository.name}" distribution`}
            id='create_distribution'
          />
        </>,
      )}

      {formGroup(
        'pulp_labels',
        t`Labels`,
        t`Pulp labels in the form of 'key:value'.`,
        <>
          <div
            // prevents "N more" clicks from submitting the form
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
          >
            <PulpLabels
              labels={repository.pulp_labels}
              updateLabels={(labels) =>
                updateRepository({ ...repository, pulp_labels: labels })
              }
            />
          </div>
        </>,
      )}

      {formGroup(
        'private',
        t`Make private`,
        t`Make the repository private.`,
        <Checkbox
          id='private'
          isChecked={repository.private}
          label={t`Make private`}
          onChange={(_event, value) =>
            updateRepository({ ...repository, private: value })
          }
        />,
      )}

      {formGroup(
        'remote',
        plugin === 'npm' ? t`Default remote` : t`Remote`,
        plugin === 'npm'
          ? t`The default remote. For npm, you can also attach additional remotes below and sync all of them into this repository.`
          : t`Setting a remote allows a repository to sync from elsewhere.`,
        <>
          <div data-cy='remote'>
            {remotes ? (
              <Typeahead
                loadResults={loadRemotes}
                onClear={() => updateRepository({ ...repository, remote: null })}
                onSelect={(_event, value) => {
                  const nextRemoteHref = remotes.find(
                    ({ name }) => name === value,
                  )?.pulp_href;

                  if (plugin === 'npm') {
                    const nextSelectedRemotes = Array.from(
                      new Set(
                        [
                          ...selectedNpmRemoteHrefs,
                          nextRemoteHref,
                        ].filter(Boolean),
                      ),
                    );
                    updateRepository({
                      ...repository,
                      remote: nextRemoteHref || null,
                      selected_remotes: nextSelectedRemotes,
                    });
                    return;
                  }

                  updateRepository({
                    ...repository,
                    remote: nextRemoteHref,
                  });
                }}
                placeholderText={t`Select a remote`}
                results={remotes}
                selections={
                  selectedRemote
                    ? [
                        {
                          name: selectedRemote.name,
                          id: selectedRemote.pulp_href,
                        },
                      ]
                    : []
                }
              />
            ) : null}
            {remotesError ? (
              <span
                style={{
                  color: 'var(--pf-v5-global--danger-color--200)',
                }}
              >
                {t`Failed to load remotes: ${remotesError}`}
              </span>
            ) : null}
            {!remotes && !remotesError ? <Spinner size='sm' /> : null}
          </div>
        </>,
      )}

      {plugin === 'npm' &&
        formGroup(
          'selected_remotes',
          t`Additional remotes`,
          t`Optional. Add more npm remotes here. Sync will include the default remote and all additional remotes.`,
          <>
            <div data-cy='selected_remotes'>
              {remotes ? (
                <Typeahead
                  loadResults={loadRemotes}
                  multiple
                  onClear={() =>
                    updateRepository({
                      ...repository,
                      selected_remotes: repository?.remote
                        ? [repository.remote]
                        : [],
                    })
                  }
                  onSelect={(_event, value) => {
                    const selectedRemoteHref = remotes.find(
                      ({ name }) => name === value,
                    )?.pulp_href;

                    if (!selectedRemoteHref) {
                      return;
                    }

                    const nextSelectedRemotes = [...selectedNpmRemoteHrefs];
                    const i = nextSelectedRemotes.findIndex(
                      (href) => href === selectedRemoteHref,
                    );
                    if (i === -1) {
                      nextSelectedRemotes.push(selectedRemoteHref);
                    } else {
                      nextSelectedRemotes.splice(i, 1);
                    }

                    if (repository?.remote) {
                      nextSelectedRemotes.push(repository.remote);
                    }

                    updateRepository({
                      ...repository,
                      selected_remotes: Array.from(
                        new Set(nextSelectedRemotes),
                      ),
                    });
                  }}
                  placeholderText={t`Select additional remotes`}
                  results={remotes}
                  selections={selectedAdditionalNpmRemotes.map((remote) => ({
                    name: remote.name,
                    id: remote.pulp_href,
                  }))}
                />
              ) : null}
              <FormFieldHelper
                variant={'selected_remotes' in errorMessages ? 'error' : 'default'}
              >
                {errorMessages['selected_remotes']}
              </FormFieldHelper>
            </div>
          </>,
        )}

      {plugin === 'debian' &&
        formGroup(
          'signing_service',
          t`Signing service`,
          t`Optional. If set, Pulp will sign published APT Release metadata and generate InRelease/Release.gpg. This must be a Debian APT signing service created with class "deb:AptReleaseSigningService".`,
          <>
            <div data-cy='signing_service'>
              {signingServices ? (
                <Typeahead
                  loadResults={loadSigningServices}
                  onClear={() =>
                    updateRepository({
                      ...repository,
                      signing_service: null,
                    })
                  }
                  onSelect={(_event, value) => {
                    const selected = signingServices.find(
                      ({ name }) => name === value,
                    );
                    updateRepository({
                      ...repository,
                      signing_service: selected?.pulp_href || null,
                    });
                  }}
                  placeholderText={t`Select a signing service`}
                  results={signingServices}
                  selections={
                    selectedSigningService
                      ? [
                          {
                            name: selectedSigningService.name,
                            id: selectedSigningService.pulp_href,
                          },
                        ]
                      : []
                  }
                />
              ) : null}
              {signingServicesError ? (
                <span
                  style={{
                    color: 'var(--pf-v5-global--danger-color--200)',
                  }}
                >
                  {t`Failed to load signing services: ${signingServicesError}`}
                </span>
              ) : null}
              {!signingServices && !signingServicesError ? (
                <Spinner size='sm' />
              ) : null}
            </div>
          </>,
        )}

      {errorMessages['__nofield'] ? (
        <span
          style={{
            color: 'var(--pf-v5-global--danger-color--200)',
          }}
        >
          {errorMessages['__nofield']}
        </span>
      ) : null}

      <ActionGroup key='actions'>
        <Button
          isDisabled={!isValid}
          key='confirm'
          variant='primary'
          onClick={() =>
            onSave({
              createDistribution,
            })
          }
        >
          {t`Save`}
        </Button>
        <Button key='cancel' variant='link' onClick={onCancel}>
          {t`Cancel`}
        </Button>
      </ActionGroup>
    </Form>
  );
};
