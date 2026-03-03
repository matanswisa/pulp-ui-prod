import { msg, t } from '@lingui/core/macro';
import { NpmRemoteAPI, type NpmRemoteType } from 'src/api';
import { Page, RemoteForm } from 'src/components';
import { Paths, formatPath } from 'src/paths';
import { parsePulpIDFromURL, taskAlert } from 'src/utilities';

const initialRemote: NpmRemoteType = {
  name: '',
  url: 'https://registry.npmjs.org/',
  ca_cert: null,
  client_cert: null,
  tls_validation: true,
  proxy_url: null,
  download_concurrency: 5,
  rate_limit: 0,

  hidden_fields: [
    'client_key',
    'proxy_username',
    'proxy_password',
    'username',
    'password',
  ].map((name) => ({ name, is_set: false })),
};

const NpmRemoteEdit = Page<NpmRemoteType>({
  breadcrumbs: ({ name }) =>
    [
      { url: formatPath(Paths.npm.remote.list), name: t`Remotes` },
      name && { url: formatPath(Paths.npm.remote.detail, { name }), name },
      name ? { name: t`Edit` } : { name: t`Add` },
    ].filter(Boolean),

  displayName: 'NpmRemoteEdit',
  errorTitle: msg`Remote could not be displayed.`,
  listUrl: formatPath(Paths.npm.remote.list),
  query: ({ name }) =>
    NpmRemoteAPI.list({ name }).then(({ data: { results } }) => results[0]),
  title: ({ name }) => name || t`Add new remote`,
  transformParams: ({ name, ...rest }) => ({
    ...rest,
    name: name !== '_' ? name : null,
  }),

  render: (item, { navigate, queueAlert, state, setState }) => {
    if (!state.remoteToEdit) {
      const remoteToEdit = {
        ...initialRemote,
        ...item,
      };
      setState({ remoteToEdit, errorMessages: {} });
    }

    const { remoteToEdit, errorMessages } = state;
    if (!remoteToEdit) {
      return null;
    }

    const saveRemote = () => {
      const data = { ...remoteToEdit };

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
        ? NpmRemoteAPI.create(data)
        : NpmRemoteAPI.smartUpdate(
            parsePulpIDFromURL(item.pulp_href),
            data,
            { ...item },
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
            formatPath(Paths.npm.remote.detail, {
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
          ? formatPath(Paths.npm.remote.detail, {
              name: item.name,
            })
          : formatPath(Paths.npm.remote.list),
      );
    };

    return (
      <RemoteForm
        allowEditName={!item}
        closeModal={closeModal}
        errorMessages={errorMessages}
        plugin='npm'
        remote={remoteToEdit}
        saveRemote={saveRemote}
        showMain
        updateRemote={(r) => setState({ remoteToEdit: r })}
      />
    );
  },
});

export default NpmRemoteEdit;
