import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import {
  ActionGroup,
  Button,
  Checkbox,
  ExpandableSection,
  Flex,
  FlexItem,
  Form,
  FormGroup,
  FormSelect,
  FormSelectOption,
  InputGroup,
  InputGroupItem,
  Modal,
  Switch,
  TextInput,
} from '@patternfly/react-core';
import DownloadIcon from '@patternfly/react-icons/dist/esm/icons/download-icon';
import ExclamationTriangleIcon from '@patternfly/react-icons/dist/esm/icons/exclamation-triangle-icon';
import { Component, type ReactNode } from 'react';
import { Spinner } from 'src/components';
import { type DebianRemoteType, type RemoteType } from '../api';
import { AppContext, type IAppContextType } from '../app-context';
import {
  Alert,
  ExternalLink,
  FileUpload,
  FormFieldHelper,
  HelpButton,
} from '../components';
import {
  type ErrorMessagesType,
  type GPGInfo,
  downloadString,
  getArchitectures,
  getComponents,
  getDistributions,
  getGPGInfo,
  validateURLHelper,
} from '../utilities';

interface IProps {
  allowEditName?: boolean;
  closeModal: () => void;
  errorMessages: ErrorMessagesType;
  plugin: 'ansible' | 'container' | 'file' | 'debian' | 'python' | 'npm';
  remote: RemoteType | DebianRemoteType;
  saveRemote: () => void;
  showMain?: boolean;
  showModal?: boolean;
  title?: string;
  updateRemote: (remote) => void;
}

interface FormFilename {
  name: string;
  original: boolean;
}

interface HiddenFieldType {
  name: string;
  is_set: boolean;
}

const decodeBase64 = (value: string): string => {
  try {
    // gpg keys are ASCII; atob is enough here.
    return typeof globalThis.atob === 'function'
      ? globalThis.atob(value)
      : value;
  } catch (e) {
    console.warn('Failed to decode base64 value:', e);
    return value;
  }
};

const extractGpgKey = (info: GPGInfo | null): string | null => {
  if (!info?.gpg_key) {
    return null;
  }
  return info.gpg_key_is_base64 ? decodeBase64(info.gpg_key) : info.gpg_key;
};

interface IState {
  filenames: {
    requirements_file: FormFilename;
    client_key: FormFilename;
    client_cert: FormFilename;
    ca_cert: FormFilename;
    gpgkey: FormFilename;
  };
  repoMetadata: {
    distributions: string[];
    components: string[];
    architectures: string[];
    gpgInfo: GPGInfo | null;
    isLoadingDistributions: boolean;
    isLoadingComponents: boolean;
    isLoadingArchitectures: boolean;
    isLoadingGPGInfo: boolean;
  };
}

function isHidden(name: string, hidden_fields: HiddenFieldType[]) {
  const field = hidden_fields.find((el) => el.name === name);
  return !!field;
}

// function isDebianRemote(remote: RemoteType | DebianRemoteType): remote is DebianRemoteType {
//   return 'distributions' in remote && 'components' in remote;
// }

function isFieldSet(name: string, hidden_fields: HiddenFieldType[]) {
  const field = hidden_fields.find((el) => el.name === name);
  if (field) {
    return field.is_set;
  } else {
    // throw `Field ${name} is not in hidden_fields`;
  }
}

const HiddenField = ({
  onClear,
  isValueSet,
  children,
}: {
  /** Specify if the value is set on the backend already */
  isValueSet: boolean;

  /** Function to set the value to null */
  onClear: () => void;

  /** Component to display when the user is allowed to update this field. */
  children: ReactNode;
}) =>
  !isValueSet ? (
    <>{children}</>
  ) : (
    <InputGroup>
      <InputGroupItem isFill>
        <TextInput
          aria-label={t`hidden value`}
          placeholder='••••••••••••••••••••••'
          type='password'
          autoComplete='off'
          isDisabled={isValueSet}
        />
      </InputGroupItem>
      {isValueSet && (
        <Button onClick={() => onClear()} variant='control'>
          {t`Clear`}
        </Button>
      )}
    </InputGroup>
  );

export class RemoteForm extends Component<IProps, IState> {
  static contextType = AppContext;

  constructor(props) {
    super(props);
    const { requirements_file, client_key, client_cert, ca_cert, gpgkey } =
      props.remote || {};

    this.state = {
      filenames: {
        requirements_file: {
          name: requirements_file ? 'requirements.yml' : '',
          original: !!requirements_file,
        },
        client_key: {
          name: client_key ? 'client_key' : '',
          original: !!client_key,
        },
        client_cert: {
          name: client_cert ? 'client_cert' : '',
          original: !!client_cert,
        },
        ca_cert: {
          name: ca_cert ? 'ca_cert' : '',
          original: !!ca_cert,
        },
        gpgkey: {
          name: gpgkey ? 'gpgkey.asc' : '',
          original: !!gpgkey,
        },
      },
      repoMetadata: {
        distributions: [],
        components: [],
        architectures: [],
        gpgInfo: null,
        isLoadingDistributions: false,
        isLoadingComponents: false,
        isLoadingArchitectures: false,
        isLoadingGPGInfo: false,
      },
    };

    // Shim in a default concurrency value to pass form validation
    if (
      this.props.plugin !== 'container' &&
      this.props.remote.download_concurrency === null
    ) {
      //Default value is 10 for Download Concurrency.
      this.updateRemote(10, 'download_concurrency');
    }
  }

  private handleUrlChange = async (url: string) => {
    if (!url) {
      return;
    }

    // Reset dependent fields
    // this.updateRemote('', 'distribution');
    // this.updateRemote('', 'component');
    // this.updateRemote('', 'architectures');
    this.updateRemote(url, 'url');

    // Clear dependent data
    this.setState({
      repoMetadata: {
        ...this.state.repoMetadata,
        distributions: [],
        components: [],
        architectures: [],
        isLoadingDistributions: true,
      },
    });

    try {
      const distributions = await getDistributions(url);
      this.setState({
        repoMetadata: {
          ...this.state.repoMetadata,
          distributions,
          isLoadingDistributions: false,
        },
      });
    } catch (error) {
      console.error('Failed to fetch distributions:', error);
      this.setState({
        repoMetadata: {
          ...this.state.repoMetadata,
          distributions: [],
          isLoadingDistributions: false,
        },
      });
    }
  };

  private handleDistributionChange = async (distribution: string) => {
    this.updateRemote(distribution, 'distributions');

    if (!distribution || !this.props.remote.url) {
      return;
    }

    // Clear dependent data and start loading
    this.setState({
      repoMetadata: {
        ...this.state.repoMetadata,
        isLoadingComponents: true,
        isLoadingGPGInfo: true,
      },
    });

    // Fetch components and GPG info in parallel
    try {
      const [components, gpgInfo] = await Promise.all([
        getComponents(this.props.remote.url, distribution),
        getGPGInfo(this.props.remote.url, distribution).catch(() => null),
      ]);

      this.setState({
        repoMetadata: {
          ...this.state.repoMetadata,
          components,
          gpgInfo,
          isLoadingComponents: false,
          isLoadingGPGInfo: false,
        },
      });

      // If the mirror endpoint returns the actual key, apply it to the remote
      // automatically so sync can verify Release/InRelease signatures.
      const key = extractGpgKey(gpgInfo);
      const remote = this.props.remote as DebianRemoteType;
      if (key && !remote.gpgkey) {
        this.updateRemote(key, 'gpgkey');
        this.setState((prev) => ({
          filenames: {
            ...prev.filenames,
            gpgkey: {
              name: gpgInfo?.gpg_key_id
                ? `${gpgInfo.gpg_key_id}.asc`
                : 'gpgkey.asc',
              original: false,
            },
          },
        }));
      }
    } catch (error) {
      console.error('Failed to fetch components:', error);
      this.setState({
        repoMetadata: {
          ...this.state.repoMetadata,
          components: [],
          gpgInfo: null,
          isLoadingComponents: false,
          isLoadingGPGInfo: false,
        },
      });
    }
  };

  private handleComponentChange = async (component: string) => {
    this.updateRemote(component, 'components');

    const remote = this.props.remote;
    if (!component || !remote.url || !remote.distributions) {
      return;
    }

    // Clear dependent data
    this.setState({
      repoMetadata: {
        ...this.state.repoMetadata,
        architectures: [],
        isLoadingArchitectures: true,
      },
    });

    try {
      const architectures = await getArchitectures(
        remote.url,
        remote.distributions,
        component,
      );
      this.setState({
        repoMetadata: {
          ...this.state.repoMetadata,
          architectures,
          isLoadingArchitectures: false,
        },
      });
    } catch (error) {
      console.error('Failed to fetch architectures:', error);
      this.setState({
        repoMetadata: {
          ...this.state.repoMetadata,
          architectures: [],
          isLoadingArchitectures: false,
        },
      });
    }
  };

  render() {
    const {
      allowEditName,
      closeModal,
      plugin,
      remote,
      saveRemote,
      showMain,
      showModal,
      title,
    } = this.props;

    if (!remote) {
      return null;
    }

    const requiredFields =
      plugin === 'debian'
        ? ['name', 'url', 'distributions', 'components', 'architectures']
        : ['name', 'url'];
    let disabledFields = allowEditName ? [] : ['name'];

    const isCommunityRemote =
      plugin === 'ansible' && remote?.url === 'https://galaxy.ansible.com/api/';

    switch (plugin) {
      case 'ansible':
        // nothing disabled
        break;

      case 'container':
      case 'debian':
        disabledFields = disabledFields.concat([
          'client_key',
          'proxy_username',
          'proxy_password',
          'username',
          'password',
          'token',
          'auth_url',
          'requirements_file',
          'signed_only',
          'sync_dependencies',
        ]);
        break;
      case 'python':
      case 'npm':
      case 'file':
        disabledFields = disabledFields.concat([
          'auth_url',
          'token',
          'requirements_file',
          'signed_only',
          'sync_dependencies',
        ]);
        break;
    }

    const save = (
      <Button
        isDisabled={!this.isValid(requiredFields)}
        key='confirm'
        variant='primary'
        onClick={() => saveRemote()}
      >
        {t`Save`}
      </Button>
    );
    const cancel = (
      <Button key='cancel' variant='link' onClick={() => closeModal()}>
        {t`Cancel`}
      </Button>
    );

    if (showMain) {
      return (
        <>
          {this.renderForm(requiredFields, disabledFields, {
            extra: (
              <ActionGroup key='actions'>
                {save}
                {cancel}
              </ActionGroup>
            ),
            isCommunityRemote,
          })}
        </>
      );
    }

    return (
      <Modal
        isOpen={showModal}
        title={title || t`Edit remote`}
        variant='small'
        onClose={() => closeModal()}
        actions={[save, cancel]}
      >
        {this.renderForm(requiredFields, disabledFields, { isCommunityRemote })}
      </Modal>
    );
  }

  private renderForm(
    requiredFields,
    disabledFields,
    {
      extra,
      isCommunityRemote,
    }: { extra?: ReactNode; isCommunityRemote: boolean },
  ) {
    const { errorMessages, remote } = this.props;
    const { filenames } = this.state;
    const pythonRemote = remote as RemoteType;
    const { collection_signing } = (this.context as IAppContextType)
      .featureFlags;

    const docsAnsibleLink = (
      <ExternalLink href='https://docs.ansible.com/ansible/latest/user_guide/collections_using.html#install-multiple-collections-with-a-requirements-file'>
        requirements.yml
      </ExternalLink>
    );

    const yamlTemplate = [
      '# Sample requirements.yaml',
      '',
      'collections:',
      '  - name: my_namespace.my_collection_name',
      '  - name: my_namespace.my_collection_name2',
    ].join('\n');

    const filename = (field) =>
      filenames[field].original ? t`(uploaded)` : filenames[field].name;

    const fileOnChange = (field) => (_event, file) => {
      this.setState(
        {
          filenames: {
            ...filenames,
            [field]: {
              name: file.name,
              original: false,
            },
          },
        },
        () => file.text().then((text) => this.updateRemote(text, field)),
      );
    };

    return (
      <Form>
        <FormGroup
          fieldId={'name'}
          label={t`Name`}
          isRequired={requiredFields.includes('name')}
        >
          <TextInput
            validated={'name' in errorMessages ? 'error' : 'default'}
            isRequired={requiredFields.includes('name')}
            isDisabled={disabledFields.includes('name')}
            id='name'
            type='text'
            value={remote.name || ''}
            onChange={(_event, value) => this.updateRemote(value, 'name')}
          />
          <FormFieldHelper
            variant={'name' in errorMessages ? 'error' : 'default'}
          >
            {errorMessages['name']}
          </FormFieldHelper>
        </FormGroup>

        <FormGroup
          fieldId={'url'}
          label={t`URL`}
          labelIcon={
            <HelpButton content={t`The URL of an external content source.`} />
          }
          isRequired={requiredFields.includes('url')}
        >
          <TextInput
            validated={
              validateURLHelper(errorMessages['url'], remote.url).variant
            }
            isRequired={requiredFields.includes('url')}
            isDisabled={false}
            id='url'
            type='text'
            value={remote.url || ''}
            onChange={(_event, value) => {
              _event.preventDefault();
              this.updateRemote(value, 'url');

              if (value && this.props.plugin === 'debian') {
                this.handleUrlChange(value);
              }
            }}
          />
          <FormFieldHelper
            {...validateURLHelper(errorMessages['url'], remote.url)}
          />
        </FormGroup>

        {this.props.plugin === 'python' && (
          <>
            <FormGroup
              fieldId={'includes'}
              label={t`Includes`}
              labelIcon={
                <HelpButton
                  content={t`Optional comma-separated package names to allow.`}
                />
              }
            >
              <TextInput
                id='includes'
                type='text'
                value={
                  Array.isArray(pythonRemote.includes)
                    ? pythonRemote.includes.join(',')
                    : pythonRemote.includes || ''
                }
                onChange={(_event, value) =>
                  this.updateRemote(value, 'includes')
                }
              />
              <FormFieldHelper>{errorMessages['includes']}</FormFieldHelper>
            </FormGroup>

            <FormGroup
              fieldId={'excludes'}
              label={t`Excludes`}
              labelIcon={
                <HelpButton
                  content={t`Optional comma-separated package names to block.`}
                />
              }
            >
              <TextInput
                id='excludes'
                type='text'
                value={
                  Array.isArray(pythonRemote.excludes)
                    ? pythonRemote.excludes.join(',')
                    : pythonRemote.excludes || ''
                }
                onChange={(_event, value) =>
                  this.updateRemote(value, 'excludes')
                }
              />
              <FormFieldHelper>{errorMessages['excludes']}</FormFieldHelper>
            </FormGroup>

            <FormGroup
              fieldId={'package_types'}
              label={t`Package types`}
              labelIcon={
                <HelpButton
                  content={t`Comma-separated values. Typical defaults: sdist, bdist_wheel.`}
                />
              }
            >
              <TextInput
                id='package_types'
                type='text'
                value={
                  Array.isArray(pythonRemote.package_types)
                    ? pythonRemote.package_types.join(',')
                    : pythonRemote.package_types || ''
                }
                onChange={(_event, value) =>
                  this.updateRemote(value, 'package_types')
                }
              />
              <FormFieldHelper>
                {errorMessages['package_types']}
              </FormFieldHelper>
            </FormGroup>

            <FormGroup
              fieldId={'exclude_platforms'}
              label={t`Exclude platforms`}
              labelIcon={
                <HelpButton
                  content={t`Optional comma-separated platform tags to exclude.`}
                />
              }
            >
              <TextInput
                id='exclude_platforms'
                type='text'
                value={
                  Array.isArray(pythonRemote.exclude_platforms)
                    ? pythonRemote.exclude_platforms.join(',')
                    : pythonRemote.exclude_platforms || ''
                }
                onChange={(_event, value) =>
                  this.updateRemote(value, 'exclude_platforms')
                }
              />
              <FormFieldHelper>
                {errorMessages['exclude_platforms']}
              </FormFieldHelper>
            </FormGroup>

            <FormGroup fieldId={'prereleases'} label={t`Include pre-releases`}>
              <Checkbox
                id='prereleases'
                isChecked={!!pythonRemote.prereleases}
                onChange={(_event, value) =>
                  this.updateRemote(value, 'prereleases')
                }
                label={t`Sync pre-release versions`}
              />
            </FormGroup>

            <FormGroup
              fieldId={'provenance'}
              label={t`Collect provenance metadata`}
            >
              <Checkbox
                id='provenance'
                isChecked={!!pythonRemote.provenance}
                onChange={(_event, value) =>
                  this.updateRemote(value, 'provenance')
                }
                label={t`Enable provenance`}
              />
            </FormGroup>

            <FormGroup
              fieldId={'keep_latest_packages'}
              label={t`Keep latest packages`}
              labelIcon={
                <HelpButton
                  content={t`How many latest package versions to retain. 0 keeps all.`}
                />
              }
            >
              <TextInput
                id='keep_latest_packages'
                type='number'
                value={pythonRemote.keep_latest_packages || ''}
                onChange={(_event, value) =>
                  this.updateRemote(value, 'keep_latest_packages')
                }
              />
              <FormFieldHelper>
                {errorMessages['keep_latest_packages']}
              </FormFieldHelper>
            </FormGroup>
          </>
        )}

        {this.props.plugin === 'debian' && (
          <>
            <FormGroup
              fieldId={'distribution'}
              label={t`Distribution`}
              labelIcon={
                <HelpButton
                  content={t`The distribution is the path from the repository root to the "Release" file you want to access.`}
                />
              }
              isRequired={requiredFields.includes('distribution')}
            >
              {this.state.repoMetadata.isLoadingDistributions ? (
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  <Spinner size='md' />
                  <span
                    style={{ marginLeft: '8px' }}
                  >{t`Loading distributions...`}</span>
                </div>
              ) : (
                <FormSelect
                  id='distribution'
                  value={remote.distributions || ''}
                  isDisabled={
                    !remote.url ||
                    this.state.repoMetadata.distributions.length === 0
                  }
                  onChange={(_event, value) =>
                    this.handleDistributionChange(value)
                  }
                >
                  <FormSelectOption
                    value=''
                    label={t`Select a distribution`}
                    isDisabled
                  />
                  {this.state.repoMetadata.distributions.map((dist) => (
                    <FormSelectOption key={dist} value={dist} label={dist} />
                  ))}
                </FormSelect>
              )}
              <FormFieldHelper
                variant={'distribution' in errorMessages ? 'error' : 'default'}
              >
                {errorMessages['distribution']}
              </FormFieldHelper>
            </FormGroup>

            <FormGroup
              fieldId={'component'}
              label={t`Component`}
              labelIcon={
                <HelpButton
                  content={t`The component represents a group of packages.`}
                />
              }
              isRequired={requiredFields.includes('component')}
            >
              {this.state.repoMetadata.isLoadingComponents ? (
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  <Spinner size='md' />
                  <span
                    style={{ marginLeft: '8px' }}
                  >{t`Loading components...`}</span>
                </div>
              ) : (
                <FormSelect
                  id='component'
                  value={remote.components || ''}
                  isDisabled={
                    !remote.distributions ||
                    this.state.repoMetadata.components.length === 0
                  }
                  onChange={(_event, value) =>
                    this.handleComponentChange(value)
                  }
                >
                  <FormSelectOption
                    value=''
                    label={t`Select a component`}
                    isDisabled
                  />
                  {this.state.repoMetadata.components.map((comp) => (
                    <FormSelectOption key={comp} value={comp} label={comp} />
                  ))}
                </FormSelect>
              )}
              <FormFieldHelper
                variant={'component' in errorMessages ? 'error' : 'default'}
              >
                {errorMessages['component']}
              </FormFieldHelper>
            </FormGroup>

            <FormGroup
              fieldId={'architectures'}
              label={t`Architectures`}
              labelIcon={
                <HelpButton content={t`The architecture of the packages.`} />
              }
              isRequired={requiredFields.includes('architectures')}
            >
              {this.state.repoMetadata.isLoadingArchitectures ? (
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  <Spinner size='md' />
                  <span
                    style={{ marginLeft: '8px' }}
                  >{t`Loading architectures...`}</span>
                </div>
              ) : (
                <FormSelect
                  id='architectures'
                  value={remote.architectures || ''}
                  isDisabled={
                    !remote.components ||
                    this.state.repoMetadata.architectures.length === 0
                  }
                  onChange={(_event, value) =>
                    this.updateRemote(value, 'architectures')
                  }
                >
                  <FormSelectOption
                    value=''
                    label={t`Select an architecture`}
                    isDisabled
                  />
                  {this.state.repoMetadata.architectures.map((arch) => (
                    <FormSelectOption key={arch} value={arch} label={arch} />
                  ))}
                </FormSelect>
              )}
              <FormFieldHelper
                variant={'architectures' in errorMessages ? 'error' : 'default'}
              >
                {errorMessages['architectures']}
              </FormFieldHelper>
            </FormGroup>
          </>
        )}

        {this.props.plugin === 'debian' && (
          <FormGroup
            fieldId={'gpgkey'}
            label={t`GPG Key`}
            labelIcon={
              <HelpButton
                content={t`A GPG public key used to verify the Release file signature. Required for secure syncing.`}
              />
            }
          >
            {this.state.repoMetadata.isLoadingGPGInfo ? (
              <div style={{ display: 'flex', alignItems: 'center' }}>
                <Spinner size='md' />
                <span
                  style={{ marginLeft: '8px' }}
                >{t`Checking GPG signature...`}</span>
              </div>
            ) : this.state.repoMetadata.gpgInfo ? (
              <>
                {this.state.repoMetadata.gpgInfo.is_signed ? (
                  <Alert
                    isInline
                    variant='info'
                    title={t`Repository is GPG signed`}
                    style={{ marginBottom: '0.5rem' }}
                  >
                    {this.state.repoMetadata.gpgInfo.has_inrelease &&
                      t`InRelease file found. `}
                    {this.state.repoMetadata.gpgInfo.has_release_gpg &&
                      t`Release.gpg file found. `}
                    {this.state.repoMetadata.gpgInfo.gpg_key_id && (
                      <span>{t`Key ID: ${this.state.repoMetadata.gpgInfo.gpg_key_id}`}</span>
                    )}
                    {extractGpgKey(this.state.repoMetadata.gpgInfo) ? (
                      <div>{t`Public key was fetched and will be saved on this remote when you click Save.`}</div>
                    ) : this.state.repoMetadata.gpgInfo.gpg_key_url ? (
                      <div>
                        {t`Key detected but public key was not fetched automatically. `}
                        <ExternalLink
                          href={this.state.repoMetadata.gpgInfo.gpg_key_url}
                        >
                          {t`Open key URL`}
                        </ExternalLink>
                      </div>
                    ) : null}
                  </Alert>
                ) : (
                  <Alert
                    isInline
                    variant='warning'
                    title={t`Repository does not appear to be signed`}
                    style={{ marginBottom: '0.5rem' }}
                  >
                    {t`No Release.gpg or InRelease file found. Syncing without GPG verification.`}
                  </Alert>
                )}
              </>
            ) : null}
            <Flex>
              <FlexItem grow={{ default: 'grow' }}>
                <FileUpload
                  validated={'gpgkey' in errorMessages ? 'error' : 'default'}
                  id='gpgkey'
                  type='text'
                  filename={filename('gpgkey')}
                  value={(remote as DebianRemoteType).gpgkey || ''}
                  hideDefaultPreview
                  onFileInputChange={fileOnChange('gpgkey')}
                />
              </FlexItem>
              <FlexItem>
                <Button
                  isDisabled={!(remote as DebianRemoteType).gpgkey}
                  onClick={() =>
                    downloadString(
                      (remote as DebianRemoteType).gpgkey,
                      filenames.gpgkey.name || 'gpgkey.asc',
                    )
                  }
                  variant='plain'
                  aria-label={t`Download GPG key file`}
                >
                  <DownloadIcon />
                </Button>
              </FlexItem>
            </Flex>
            <FormFieldHelper
              variant={'gpgkey' in errorMessages ? 'error' : 'default'}
            >
              {errorMessages['gpgkey']}
            </FormFieldHelper>
          </FormGroup>
        )}

        {!disabledFields.includes('signed_only') && collection_signing ? (
          <FormGroup
            fieldId={'signed_only'}
            label={t`Download only signed collections`}
          >
            {isCommunityRemote && this.props.remote.signed_only ? (
              <Alert
                isInline
                variant='warning'
                title={t`Community content will never be synced if this setting is enabled`}
              />
            ) : null}
            <Switch
              id='signed_only'
              isChecked={!!remote.signed_only}
              onChange={(_event, value) =>
                this.updateRemote(value, 'signed_only')
              }
            />
          </FormGroup>
        ) : null}

        {!disabledFields.includes('sync_dependencies') ? (
          <FormGroup
            fieldId={'sync_dependencies'}
            label={t`Include all dependencies when syncing a collection.`}
          >
            <Switch
              id='sync_dependencies'
              isChecked={!!remote.sync_dependencies}
              onChange={(_event, value) =>
                this.updateRemote(value, 'sync_dependencies')
              }
            />
          </FormGroup>
        ) : null}

        {!disabledFields.includes('token') && (
          <FormGroup
            fieldId={'token'}
            label={t`Token`}
            labelIcon={
              <HelpButton
                content={t`Token for authenticating to the server URL.`}
              />
            }
            isRequired={requiredFields.includes('token')}
          >
            <HiddenField
              isValueSet={isFieldSet('token', remote.hidden_fields)}
              onClear={() => this.updateIsSet('token', false)}
            >
              <TextInput
                validated={'token' in errorMessages ? 'error' : 'default'}
                isRequired={requiredFields.includes('token')}
                type='password'
                autoComplete='off'
                id='token'
                value={remote.token || ''}
                onChange={(_event, value) => this.updateRemote(value, 'token')}
              />
            </HiddenField>
            <FormFieldHelper
              variant={'token' in errorMessages ? 'error' : 'default'}
            >
              {errorMessages['token']}
            </FormFieldHelper>
          </FormGroup>
        )}

        {!disabledFields.includes('auth_url') && (
          <FormGroup
            fieldId={'auth_url'}
            label={t`SSO URL`}
            labelIcon={<HelpButton content={t`Single sign on URL.`} />}
            isRequired={requiredFields.includes('auth_url')}
          >
            <TextInput
              validated={'auth_url' in errorMessages ? 'error' : 'default'}
              isRequired={requiredFields.includes('auth_url')}
              id='ssoUrl'
              type='text'
              value={this.props.remote.auth_url || ''}
              onChange={(_event, value) => this.updateRemote(value, 'auth_url')}
            />
            <FormFieldHelper
              variant={'auth_url' in errorMessages ? 'error' : 'default'}
            >
              {errorMessages['auth_url']}
            </FormFieldHelper>
          </FormGroup>
        )}

        {!disabledFields.includes('requirements_file') && (
          <FormGroup
            fieldId={'yaml'}
            label={t`YAML requirements`}
            labelIcon={
              <HelpButton
                content={
                  <Trans>
                    This uses the same {docsAnsibleLink} format as the
                    ansible-galaxy CLI with the caveat that roles aren&apos;t
                    supported and the source parameter is not supported.
                  </Trans>
                }
              />
            }
            isRequired={requiredFields.includes('requirements_file')}
          >
            {isCommunityRemote && !this.props.remote.requirements_file ? (
              <Alert
                isInline
                variant='warning'
                title={t`YAML requirements are required to sync from Galaxy`}
              />
            ) : null}
            <Flex>
              <FlexItem grow={{ default: 'grow' }}>
                <FileUpload
                  validated={
                    'requirements_file' in errorMessages ? 'error' : 'default'
                  }
                  isRequired={requiredFields.includes('requirements_file')}
                  id='requirements_file'
                  type='text'
                  filename={filename('requirements_file')}
                  value={this.props.remote.requirements_file || ''}
                  hideDefaultPreview
                  onFileInputChange={fileOnChange('requirements_file')}
                />
              </FlexItem>
              <FlexItem>
                <Button
                  isDisabled={!this.props.remote.requirements_file}
                  onClick={() =>
                    downloadString(
                      this.props.remote.requirements_file,
                      filenames.requirements_file.name,
                    )
                  }
                  variant='plain'
                  aria-label={t`Download requirements file`}
                >
                  <DownloadIcon />
                </Button>
              </FlexItem>
            </Flex>
            <ExpandableSection
              toggleTextExpanded={t`Close YAML editor`}
              toggleTextCollapsed={t`Edit in YAML editor`}
            >
              <Flex>
                <FlexItem grow={{ default: 'grow' }}>
                  <ExclamationTriangleIcon />{' '}
                  {t`If you populate this requirements file, this remote will only sync collections from this file, otherwise all collections will be synchronized.`}
                  <textarea
                    value={this.props.remote.requirements_file}
                    onChange={(value) =>
                      this.updateRemote(value, 'requirements_file')
                    }
                  />
                  {this.props.remote.requirements_file == null ? (
                    <>
                      <pre>{yamlTemplate}</pre>
                      <Button
                        variant='plain'
                        onClick={() =>
                          this.updateRemote(yamlTemplate, 'requirements_file')
                        }
                      >{t`Use template`}</Button>
                      <Button
                        variant='plain'
                        onClick={() =>
                          this.updateRemote('\n', 'requirements_file')
                        }
                      >{t`Start from scratch`}</Button>
                    </>
                  ) : null}
                </FlexItem>
              </Flex>
            </ExpandableSection>
            <FormFieldHelper
              variant={
                'requirements_file' in errorMessages ? 'error' : 'default'
              }
            >
              {errorMessages['requirements_file']}
            </FormFieldHelper>
          </FormGroup>
        )}

        <FormGroup
          data-cy='username'
          fieldId={'username'}
          label={t`Username`}
          labelIcon={
            <HelpButton
              content={
                disabledFields.includes('token')
                  ? t`The username to be used for authentication when syncing.`
                  : t`The username to be used for authentication when syncing. This is not required when using a token.`
              }
            />
          }
          isRequired={requiredFields.includes('username')}
        >
          <HiddenField
            isValueSet={
              isHidden('username', remote.hidden_fields) &&
              isFieldSet('username', remote.hidden_fields)
            }
            onClear={() => this.updateIsSet('username', false)}
          >
            <TextInput
              validated={'username' in errorMessages ? 'error' : 'default'}
              isRequired={requiredFields.includes('username')}
              isDisabled={disabledFields.includes('username')}
              id='username'
              type='text'
              value={remote.username || ''}
              onChange={(_event, value) => this.updateRemote(value, 'username')}
            />
          </HiddenField>
          <FormFieldHelper
            variant={'username' in errorMessages ? 'error' : 'default'}
          >
            {errorMessages['username']}
          </FormFieldHelper>
        </FormGroup>

        <FormGroup
          data-cy='password'
          fieldId={'password'}
          label={t`Password`}
          labelIcon={
            <HelpButton
              content={
                disabledFields.includes('token')
                  ? t`The password to be used for authentication when syncing.`
                  : t`The password to be used for authentication when syncing. This is not required when using a token.`
              }
            />
          }
          isRequired={requiredFields.includes('password')}
        >
          <HiddenField
            isValueSet={isFieldSet('password', remote.hidden_fields)}
            onClear={() => this.updateIsSet('password', false)}
          >
            <TextInput
              validated={'password' in errorMessages ? 'error' : 'default'}
              isRequired={requiredFields.includes('password')}
              isDisabled={disabledFields.includes('password')}
              id='password'
              type='password'
              autoComplete='off'
              value={remote.password || ''}
              onChange={(_event, value) => this.updateRemote(value, 'password')}
            />
          </HiddenField>
          <FormFieldHelper
            variant={'password' in errorMessages ? 'error' : 'default'}
          >
            {errorMessages['password']}
          </FormFieldHelper>
        </FormGroup>

        <ExpandableSection
          toggleTextExpanded={t`Hide advanced options`}
          toggleTextCollapsed={t`Show advanced options`}
        >
          <div className='pf-v5-c-form'>
            <FormGroup
              fieldId={'proxy_url'}
              label={t`Proxy URL`}
              isRequired={requiredFields.includes('proxy_url')}
            >
              <TextInput
                validated={'proxy_url' in errorMessages ? 'error' : 'default'}
                isRequired={requiredFields.includes('proxy_url')}
                isDisabled={disabledFields.includes('proxy_url')}
                id='proxy_url'
                type='text'
                value={remote.proxy_url || ''}
                onChange={(_event, value) =>
                  this.updateRemote(value, 'proxy_url')
                }
              />
              <FormFieldHelper
                variant={'proxy_url' in errorMessages ? 'error' : 'default'}
              >
                {errorMessages['proxy_url']}
              </FormFieldHelper>
            </FormGroup>

            <FormGroup
              data-cy='proxy_username'
              fieldId={'proxy_username'}
              label={t`Proxy username`}
              isRequired={requiredFields.includes('proxy_username')}
            >
              <HiddenField
                isValueSet={
                  isHidden('proxy_username', remote.hidden_fields) &&
                  isFieldSet('proxy_username', remote.hidden_fields)
                }
                onClear={() => this.updateIsSet('proxy_username', false)}
              >
                <TextInput
                  validated={
                    'proxy_username' in errorMessages ? 'error' : 'default'
                  }
                  isRequired={requiredFields.includes('proxy_username')}
                  isDisabled={disabledFields.includes('proxy_username')}
                  id='proxy_username'
                  type='text'
                  value={remote.proxy_username || ''}
                  onChange={(_event, value) =>
                    this.updateRemote(value, 'proxy_username')
                  }
                />
              </HiddenField>
              <FormFieldHelper
                variant={
                  'proxy_username' in errorMessages ? 'error' : 'default'
                }
              >
                {errorMessages['proxy_username']}
              </FormFieldHelper>
            </FormGroup>

            <FormGroup
              data-cy='proxy_password'
              fieldId={'proxy_password'}
              label={t`Proxy password`}
              isRequired={requiredFields.includes('proxy_password')}
            >
              <HiddenField
                isValueSet={isFieldSet('proxy_password', remote.hidden_fields)}
                onClear={() => this.updateIsSet('proxy_password', false)}
              >
                <TextInput
                  validated={
                    'proxy_password' in errorMessages ? 'error' : 'default'
                  }
                  isRequired={requiredFields.includes('proxy_password')}
                  isDisabled={disabledFields.includes('proxy_password')}
                  id='proxy_password'
                  type='password'
                  autoComplete='off'
                  value={remote.proxy_password || ''}
                  onChange={(_event, value) =>
                    this.updateRemote(value, 'proxy_password')
                  }
                />
              </HiddenField>
              <FormFieldHelper
                variant={
                  'proxy_password' in errorMessages ? 'error' : 'default'
                }
              >
                {errorMessages['proxy_password']}
              </FormFieldHelper>
            </FormGroup>

            <FormGroup
              fieldId={'tls_validation'}
              label={t`TLS validation`}
              labelIcon={
                <HelpButton
                  content={t`If selected, TLS peer validation must be performed.`}
                />
              }
              isRequired={requiredFields.includes('tls_validation')}
            >
              <Checkbox
                onChange={(_event, value) =>
                  this.updateRemote(value, 'tls_validation')
                }
                id='tls_validation'
                isChecked={remote.tls_validation}
              />
              <FormFieldHelper
                variant={
                  'tls_validation' in errorMessages ? 'error' : 'default'
                }
              >
                {errorMessages['tls_validation']}
              </FormFieldHelper>
            </FormGroup>

            <FormGroup
              fieldId={'client_key'}
              label={t`Client key`}
              labelIcon={
                <HelpButton
                  content={t`A PEM encoded private key used for authentication.`}
                />
              }
              isRequired={requiredFields.includes('client_key')}
            >
              <HiddenField
                isValueSet={isFieldSet('client_key', remote.hidden_fields)}
                onClear={() => this.updateIsSet('client_key', false)}
              >
                <FileUpload
                  data-cy='client_key'
                  validated={
                    'client_key' in errorMessages ? 'error' : 'default'
                  }
                  isRequired={requiredFields.includes('client_key')}
                  id='client_key'
                  type='text'
                  filename={filename('client_key')}
                  value={this.props.remote.client_key || ''}
                  hideDefaultPreview
                  onFileInputChange={fileOnChange('client_key')}
                />
              </HiddenField>
              <FormFieldHelper
                variant={'client_key' in errorMessages ? 'error' : 'default'}
              >
                {errorMessages['client_key']}
              </FormFieldHelper>
            </FormGroup>

            <FormGroup
              fieldId={'client_cert'}
              label={t`Client certificate`}
              labelIcon={
                <HelpButton
                  content={t`A PEM encoded client certificate used for authentication.`}
                />
              }
              isRequired={requiredFields.includes('client_cert')}
            >
              <Flex>
                <FlexItem grow={{ default: 'grow' }}>
                  <FileUpload
                    validated={
                      'client_cert' in errorMessages ? 'error' : 'default'
                    }
                    isRequired={requiredFields.includes('client_cert')}
                    id='client_cert'
                    type='text'
                    filename={filename('client_cert')}
                    value={this.props.remote.client_cert || ''}
                    hideDefaultPreview
                    onFileInputChange={fileOnChange('client_cert')}
                  />
                </FlexItem>
                <FlexItem>
                  <Button
                    data-cy='client_cert'
                    isDisabled={!this.props.remote.client_cert}
                    onClick={() =>
                      downloadString(
                        this.props.remote.client_cert,
                        filenames.client_cert.name,
                      )
                    }
                    variant='plain'
                    aria-label={t`Download client certification file`}
                  >
                    <DownloadIcon />
                  </Button>
                </FlexItem>
              </Flex>
              <FormFieldHelper
                variant={'client_cert' in errorMessages ? 'error' : 'default'}
              >
                {errorMessages['client_cert']}
              </FormFieldHelper>
            </FormGroup>

            <FormGroup
              fieldId={'ca_cert'}
              label={t`CA certificate`}
              labelIcon={
                <HelpButton
                  content={t`A PEM encoded client certificate used for authentication.`}
                />
              }
              isRequired={requiredFields.includes('ca_cert')}
            >
              <Flex>
                <FlexItem grow={{ default: 'grow' }}>
                  <FileUpload
                    validated={'ca_cert' in errorMessages ? 'error' : 'default'}
                    isRequired={requiredFields.includes('ca_cert')}
                    id='ca_cart'
                    type='text'
                    filename={filename('ca_cert')}
                    value={this.props.remote.ca_cert || ''}
                    hideDefaultPreview
                    onFileInputChange={fileOnChange('ca_cert')}
                  />
                </FlexItem>
                <FlexItem>
                  <Button
                    data-cy='ca_cert'
                    isDisabled={!this.props.remote.ca_cert}
                    onClick={() =>
                      downloadString(
                        this.props.remote.ca_cert,
                        filenames.ca_cert.name,
                      )
                    }
                    variant='plain'
                    aria-label={t`Download CA certification file`}
                  >
                    <DownloadIcon />
                  </Button>
                </FlexItem>
              </Flex>
              <FormFieldHelper
                variant={'ca_cert' in errorMessages ? 'error' : 'default'}
              >
                {errorMessages['ca_cert']}
              </FormFieldHelper>
            </FormGroup>

            <FormGroup
              fieldId={'download_concurrency'}
              label={t`Download concurrency`}
              labelIcon={
                <HelpButton
                  content={t`Total number of simultaneous connections.`}
                />
              }
            >
              <TextInput
                id='download_concurrency'
                type='number'
                value={remote.download_concurrency || ''}
                // validated={
                //   !this.isNumericSet(remote.download_concurrency) ||
                //   remote.download_concurrency > 0
                //     ? 'default'
                //     : 'error'
                // }
                onChange={(_event, value) =>
                  this.updateRemote(value, 'download_concurrency')
                }
              />
              {/* <FormFieldHelper
                variant={
                  !this.isNumericSet(remote.download_concurrency) ||
                  remote.download_concurrency > 0
                    ? 'default'
                    : 'error'
                }
              >{t`Number must be greater than 0`}</FormFieldHelper> */}
            </FormGroup>

            <FormGroup
              fieldId={'rate_limit'}
              label={t`Rate limit`}
              labelIcon={
                <HelpButton
                  content={t`Limits total download rate in requests per second.`}
                />
              }
            >
              <TextInput
                id='rate_limit'
                type='number'
                value={remote.rate_limit || ''}
                onChange={(_event, value) =>
                  this.updateRemote(value, 'rate_limit')
                }
              />
              <FormFieldHelper
                variant={
                  !this.isNumericSet(remote.rate_limit) ||
                  Number.isInteger(remote.rate_limit)
                    ? 'default'
                    : 'error'
                }
              >
                {t`Must be an integer.`}
              </FormFieldHelper>
            </FormGroup>
          </div>
        </ExpandableSection>
        {errorMessages['__nofield'] ? (
          <span
            style={{
              color: 'var(--pf-v5-global--danger-color--200)',
            }}
          >
            {errorMessages['__nofield']}
          </span>
        ) : null}
        {extra}
      </Form>
    );
  }

  private isValid(requiredFields) {
    const { plugin, remote } = this.props;

    for (const field of requiredFields) {
      if (!remote[field] || remote[field] === '') {
        return false;
      }
    }

    if (plugin !== 'container') {
      // only required in remotes, not registries
      if (remote.download_concurrency < 1) {
        return false;
      }
    }

    if (validateURLHelper(null, remote.url).variant == 'error') {
      return false;
    }

    return true;
  }

  private updateIsSet(fieldName: string, value: boolean) {
    const { remote } = this.props;

    const newFields: HiddenFieldType[] = remote.hidden_fields.map((field) =>
      field.name === fieldName ? { ...field, is_set: value } : field,
    );

    this.props.updateRemote({
      ...remote,
      [fieldName]: null,
      hidden_fields: newFields,
    });
  }

  private updateRemote(value, field) {
    const { remote } = this.props;

    const numericFields = [
      'download_concurrency',
      'keep_latest_packages',
      'rate_limit',
    ];
    if (numericFields.includes(field)) {
      value = Number.isInteger(value)
        ? value
        : Number.isNaN(parseInt(value, 10))
          ? null
          : parseInt(value, 10);
    }

    const updatedRemote = { ...remote, [field]: value };
    this.props.updateRemote(updatedRemote);
  }

  private isNumericSet(value) {
    return value != null && value !== '';
  }
}
