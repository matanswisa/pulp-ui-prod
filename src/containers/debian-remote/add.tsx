import { msg, t } from '@lingui/core/macro';
import { DebianRemoteAPI, type DebianRemoteType } from '../../api';
import { Page, RemoteForm } from '../../components';
import { Paths, formatPath } from '../../paths';
import { parsePulpIDFromURL, taskAlert } from '../../utilities';
import { useEffect } from 'react';


const initialRemote: DebianRemoteType = {
  name: '',
  url: '',
  distributions: '',
  components: '',
  architectures: '',

  hidden_fields: [
    'client_key',
    'proxy_username',
    'proxy_password',
    'username',
    'password',
  ].map((name) => ({ name, is_set: false })),
};


const DebianRemoteAdd = Page<DebianRemoteType>({
  breadcrumbs: ({ name }) =>
    [
      { url: formatPath(Paths.debian.remote.list), name: t`Remotes` },
      name && { url: formatPath(Paths.debian.remote.detail, { name }), name },
      name ? { name: t`Edit` } : { name: t`Add` },
    ].filter(Boolean),

  displayName: 'DebianRemoteAdd',
  errorTitle: msg`Remote could not be displayed.`,
  listUrl: formatPath(Paths.debian.remote.list),
  query: ({ name }) => {
    return DebianRemoteAPI.list({ name })
      .then(({ data: { results } }) => results[0])
      .then((remote) => {
        return DebianRemoteAPI.myPermissions(
          parsePulpIDFromURL(remote.pulp_href),
        )
          .then(({ data: { permissions } }) => permissions)
          .catch((e) => {
            console.error(e);
            return [];
          })
          .then((my_permissions) => ({ ...remote, my_permissions }));
      });
  },

  title: ({ name }) => name || t`Add new remote`,
  transformParams: ({ name, ...rest }) => ({
    ...rest,
    name: name !== '_' ? name : null,
  }),



  render: (item, { navigate, queueAlert, state, setState }) => {
    if (!state.remoteToAdd) {
      const remoteToAdd = {
        ...initialRemote,
        ...item,
      };
      setState({ remoteToAdd, errorMessages: {} });
    }

    const { remoteToAdd, errorMessages } = state;
    if (!remoteToAdd) {
      return null;
    }

    const saveRemote = () => {
      const { remoteToAdd } = state;

      // const data = { ...remoteToAdd , distributions:remoteToAdd.distribution,components:remoteToAdd.component , architectures:remoteToAdd.architecture};
      const data = {...remoteToAdd}
      
      console.log("remoteToAdd",remoteToAdd);

      
      if (!item) {
        // prevent "This field may not be blank." when writing in and then deleting username/password/etc
        // only when creating, edit diffs with item
        Object.keys(data).forEach((k) => {
          if (data[k] === '' || data[k] == null) {
            delete data[k];
          }
        });

        delete data.hidden_fields;
      }

      delete data.my_permissions;
      // delete data
      // Remove fields not supported by Debian remote API
      delete data.signed_only;
      delete data.sync_dependencies;

      // delete data.distribution;
      // delete data.component;
      // delete data.architecture;



      // api requires traling slash, fix the trivial case
      if (data.url && !data.url.includes('?') && !data.url.endsWith('/')) {
        data.url += '/';
      }

      const promise = DebianRemoteAPI.create(data)
   
      promise
        .then(({ data: task }) => {
          setState({
            errorMessages: {},
            remoteToAdd: undefined,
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
            formatPath(Paths.debian.remote.detail, {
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
      setState({ errorMessages: {}, remoteToAdd: undefined });
      navigate(
        item
          ? formatPath(Paths.debian.remote.detail, {
              name: item.name,
            })
          : formatPath(Paths.debian.remote.list),
      );
    };

    return (
      <RemoteForm
        allowEditName={!item}
        closeModal={closeModal}
        errorMessages={errorMessages}
        plugin='debian'
        remote={remoteToAdd}
        saveRemote={saveRemote}
        showMain
        updateRemote={(r) => setState({ remoteToAdd: r })}
      />
    );
  },
});

export default DebianRemoteAdd;
