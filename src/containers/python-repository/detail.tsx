import { msg, t } from '@lingui/core/macro';
import {
  pythonRepositoryDeleteAction,
  pythonRepositoryEditAction,
  pythonRepositoryPublishAction,
  pythonRepositorySyncAction,
} from 'src/actions';
import {
  PythonRemoteAPI,
  type PythonRemoteType,
  PythonRepositoryAPI,
  type PythonRepositoryType,
} from 'src/api';
import { PageWithTabs } from 'src/components';
import { Paths, formatPath } from 'src/paths';
import {
  lastSyncStatus,
  lastSynced,
  parsePulpIDFromURL,
  pluginRepositoryBasePath,
} from 'src/utilities';
import { DetailsTab } from './tab-details';
import { DistributionsTab } from './tab-distributions';

const PythonRepositoryDetail = PageWithTabs<
  PythonRepositoryType & { remoteObj?: PythonRemoteType }
>({
  breadcrumbs: ({ name }) =>
    [
      { url: formatPath(Paths.python.repository.list), name: t`Repositories` },
      { url: formatPath(Paths.python.repository.detail, { name }), name },
    ].filter(Boolean),
  displayName: 'PythonRepositoryDetail',
  errorTitle: msg`Repository could not be displayed.`,
  headerActions: [
    pythonRepositoryEditAction,
    pythonRepositorySyncAction,
    pythonRepositoryPublishAction,
    pythonRepositoryDeleteAction,
  ],
  headerDetails: (item) => (
    <>
      {item?.last_sync_task && (
        <p className='pulp-m-truncated'>
          {t`Last updated from registry`} {lastSynced(item)}{' '}
          {lastSyncStatus(item)}
        </p>
      )}
    </>
  ),
  listUrl: formatPath(Paths.python.repository.list),
  query: ({ name }) =>
    PythonRepositoryAPI.list({ name, page_size: 1 })
      .then(({ data: { results } }) => results[0])
      .then((repository) => {
        if (!repository) {
          return Promise.reject({ response: { status: 404 } });
        }

        const err = (val) => (_e) => val;

        return Promise.all([
          pluginRepositoryBasePath(
            'python',
            repository.name,
            repository.pulp_href,
          ).catch(err(null)),
          repository.remote
            ? PythonRemoteAPI.get(parsePulpIDFromURL(repository.remote))
                .then(({ data }) => data)
                .catch(() => null)
            : null,
        ]).then(([distroBasePath, remoteObj]) => ({
          ...repository,
          distroBasePath,
          remoteObj,
        }));
      }),
  renderTab: (tab, item, actionContext) =>
    ({
      details: <DetailsTab item={item} actionContext={actionContext} />,
      distributions: (
        <DistributionsTab item={item} actionContext={actionContext} />
      ),
    })[tab],
  tabs: (tab, name) => [
    {
      active: tab === 'details',
      title: t`Details`,
      link: formatPath(
        Paths.python.repository.detail,
        { name },
        { tab: 'details' },
      ),
    },
    {
      active: tab === 'distributions',
      title: t`Distributions`,
      link: formatPath(
        Paths.python.repository.detail,
        { name },
        { tab: 'distributions' },
      ),
    },
  ],
});

export default PythonRepositoryDetail;
