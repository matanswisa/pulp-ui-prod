import { msg, t } from '@lingui/core/macro';
import { PythonRemoteAPI, type PythonRemoteType } from 'src/api';
import { Page, RemoteForm } from 'src/components';
import { Paths, formatPath } from 'src/paths';
import { parsePulpIDFromURL, taskAlert } from 'src/utilities';

const initialRemote: PythonRemoteType = {
  name: '',
  url: 'https://pypi.org/',
  includes: '',
  excludes: '',
  package_types: 'sdist,bdist_wheel',
  exclude_platforms: '',
  keep_latest_packages: 0,
  prereleases: false,
  provenance: false,
  ca_cert: null,
  client_cert: null,
  tls_validation: true,
  proxy_url: null,
  download_concurrency: 10,
  rate_limit: 0,

  hidden_fields: [
    'client_key',
    'proxy_username',
    'proxy_password',
    'username',
    'password',
  ].map((name) => ({ name, is_set: false })),
};

const csvFields = [
  'includes',
  'excludes',
  'package_types',
  'exclude_platforms',
];

const joinCsv = (value?: string[] | string | null) =>
  Array.isArray(value) ? value.join(',') : (value ?? '');

const splitCsv = (value?: string[] | string | null) => {
  if (Array.isArray(value)) {
    return value.filter(Boolean);
  }

  return (value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
};

const toFormRemote = (remote: PythonRemoteType) => {
  if (!remote) {
    return remote;
  }

  const data = { ...remote };

  csvFields.forEach((field) => {
    data[field] = joinCsv(data[field]);
  });

  return data;
};

const toApiRemote = (remote: PythonRemoteType) => {
  const data = { ...remote };

  csvFields.forEach((field) => {
    const values = splitCsv(data[field]);
    // Always send list fields explicitly so clearing an input persists
    // (empty string in form -> [] in API payload).
    data[field] = values;
  });

  return data;
};

const PythonRemoteEdit = Page<PythonRemoteType>({
  breadcrumbs: ({ name }) =>
    [
      { url: formatPath(Paths.python.remote.list), name: t`Remotes` },
      name && { url: formatPath(Paths.python.remote.detail, { name }), name },
      name ? { name: t`Edit` } : { name: t`Add` },
    ].filter(Boolean),

  displayName: 'PythonRemoteEdit',
  errorTitle: msg`Remote could not be displayed.`,
  listUrl: formatPath(Paths.python.remote.list),
  query: ({ name }) =>
    PythonRemoteAPI.list({ name }).then(({ data: { results } }) => results[0]),
  title: ({ name }) => name || t`Add new remote`,
  transformParams: ({ name, ...rest }) => ({
    ...rest,
    name: name !== '_' ? name : null,
  }),

  render: (item, { navigate, queueAlert, state, setState }) => {
    if (!state.remoteToEdit) {
      const remoteToEdit = {
        ...initialRemote,
        ...toFormRemote(item),
      };
      setState({ remoteToEdit, errorMessages: {} });
    }

    const { remoteToEdit, errorMessages } = state;
    if (!remoteToEdit) {
      return null;
    }

    const saveRemote = () => {
      const { remoteToEdit } = state;

      const data = toApiRemote({ ...remoteToEdit });

      if (!item) {
        Object.keys(data).forEach((k) => {
          if (data[k] === '' || data[k] == null) {
            delete data[k];
          }
        });

        delete data.hidden_fields;
      }

      delete data.my_permissions;

      if (data.url && !data.url.includes('?') && !data.url.endsWith('/')) {
        data.url += '/';
      }

      const promise = !item
        ? PythonRemoteAPI.create(data)
        : PythonRemoteAPI.smartUpdate(
            parsePulpIDFromURL(item.pulp_href),
            data,
            toApiRemote({ ...item }),
          );

      promise
        .then(({ data: task }) => {
          setState({
            errorMessages: {},
            remoteToEdit: undefined,
          });

          queueAlert(
            item
              ? taskAlert(task, t`Update started for remote ${data.name}`)
              : {
                  variant: 'success',
                  title: t`Successfully created remote ${data.name}`,
                },
          );

          navigate(
            formatPath(Paths.python.remote.detail, {
              name: data.name,
            }),
          );
        })
        .catch(({ response: { data } }) =>
          setState({
            errorMessages: {
              __nofield: data.non_field_errors || data.detail,
              ...data,
            },
          }),
        );
    };

    const closeModal = () => {
      setState({ errorMessages: {}, remoteToEdit: undefined });
      navigate(
        item
          ? formatPath(Paths.python.remote.detail, {
              name: item.name,
            })
          : formatPath(Paths.python.remote.list),
      );
    };

    return (
      <RemoteForm
        allowEditName={!item}
        closeModal={closeModal}
        errorMessages={errorMessages}
        plugin='python'
        remote={remoteToEdit}
        saveRemote={saveRemote}
        showMain
        updateRemote={(r) => setState({ remoteToEdit: r })}
      />
    );
  },
});

export default PythonRemoteEdit;
