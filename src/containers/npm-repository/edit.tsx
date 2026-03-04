import { msg, t } from '@lingui/core/macro';
import {
  NpmDistributionAPI,
  NpmRepositoryAPI,
  type NpmRepositoryType,
} from 'src/api';
import { Page, RepositoryForm } from 'src/components';
import { Paths, formatPath } from 'src/paths';
import {
  getNpmRepositoryRemotes,
  parsePulpIDFromURL,
  setNpmRepositoryRemotes,
  taskAlert,
} from 'src/utilities';

const initialRepository: NpmRepositoryType = {
  name: '',
  description: '',
  retain_repo_versions: 1,
  pulp_labels: {},
  remote: null,
  selected_remotes: [],
};

const NpmRepositoryEdit = Page<NpmRepositoryType>({
  breadcrumbs: ({ name }) =>
    [
      { url: formatPath(Paths.npm.repository.list), name: t`Repositories` },
      name && {
        url: formatPath(Paths.npm.repository.detail, { name }),
        name,
      },
      name ? { name: t`Edit` } : { name: t`Add` },
    ].filter(Boolean),

  displayName: 'NpmRepositoryEdit',
  errorTitle: msg`Repository could not be displayed.`,
  listUrl: formatPath(Paths.npm.repository.list),
  query: ({ name }) =>
    NpmRepositoryAPI.list({ name }).then(
      ({ data: { results } }) => results[0],
    ),
  title: ({ name }) => name || t`Add new repository`,
  transformParams: ({ name, ...rest }) => ({
    ...rest,
    name: name !== '_' ? name : null,
  }),

  render: (item, { navigate, queueAlert, state, setState }) => {
    if (!state.repositoryToEdit) {
      const repositoryToEdit: NpmRepositoryType = {
        ...initialRepository,
        ...item,
        selected_remotes: getNpmRepositoryRemotes({
          remote: item?.remote,
          pulp_labels: item?.pulp_labels,
        }),
      };
      setState({ repositoryToEdit, errorMessages: {} });
    }

    const { repositoryToEdit, errorMessages } = state;
    if (!repositoryToEdit) {
      return null;
    }

    const saveRepository = ({ createDistribution }) => {
      const { repositoryToEdit } = state;

      const data = { ...repositoryToEdit };
      const selectedRemotes = getNpmRepositoryRemotes({
        remote: data?.remote,
        pulp_labels: setNpmRepositoryRemotes(
          data?.pulp_labels || {},
          data?.selected_remotes || [],
        ),
      });

      data.remote = data.remote || selectedRemotes[0] || null;
      data.pulp_labels = setNpmRepositoryRemotes(
        data.pulp_labels || {},
        selectedRemotes,
      );
      delete data.selected_remotes;

      Object.keys(data).forEach((k) => {
        if (data[k] === '') {
          data[k] = null;
        }
      });

      // Npm repository endpoint does not accept this UI-only field.
      delete data.private;

      if (item) {
        delete data.last_sync_task;
        delete data.last_synced_metadata_time;
        delete data.latest_version_href;
        delete data.pulp_created;
        delete data.pulp_href;
        delete data.versions_href;
      }

      data.pulp_labels ||= {};

      let promise = !item
        ? NpmRepositoryAPI.create(data).then(({ data: newData }) => {
            queueAlert({
              variant: 'success',
              title: t`Successfully created repository ${data.name}`,
            });

            return newData.pulp_href;
          })
        : NpmRepositoryAPI.update(
            parsePulpIDFromURL(item.pulp_href),
            data,
          ).then(({ data: task }) => {
            queueAlert(
              taskAlert(task, t`Update started for repository ${data.name}`),
            );

            return item.pulp_href;
          });

      if (createDistribution) {
        const basePathTransform = (name) =>
          name.replaceAll(/[^-a-zA-Z0-9_/]/g, '_');
        let distributionName = data.name;

        promise = promise
          .then((pulp_href) =>
            NpmDistributionAPI.create({
              name: distributionName,
              base_path: basePathTransform(distributionName),
              repository: pulp_href,
            }).catch(() => {
              distributionName =
                data.name + Math.floor(Math.random() * Number.MAX_SAFE_INTEGER);
              return NpmDistributionAPI.create({
                name: distributionName,
                base_path: basePathTransform(distributionName),
                repository: pulp_href,
              });
            }),
          )
          .then(({ data: task }) =>
            queueAlert(
              taskAlert(
                task,
                t`Creation started for distribution ${distributionName}`,
              ),
            ),
          );
      }

      promise
        .then(() => {
          setState({
            errorMessages: {},
            repositoryToEdit: undefined,
          });

          navigate(
            formatPath(Paths.npm.repository.detail, {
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
      setState({ errorMessages: {}, repositoryToEdit: undefined });
      navigate(
        item
          ? formatPath(Paths.npm.repository.detail, {
              name: item.name,
            })
          : formatPath(Paths.npm.repository.list),
      );
    };

    return (
      <RepositoryForm
        allowEditName={!item}
        errorMessages={errorMessages}
        onCancel={closeModal}
        onSave={saveRepository}
        plugin='npm'
        repository={repositoryToEdit}
        updateRepository={(r) => setState({ repositoryToEdit: r })}
      />
    );
  },
});

export default NpmRepositoryEdit;
