import { msg, t } from '@lingui/core/macro';
import {
  npmRepositoryDeleteAction,
  npmRepositoryEditAction,
  npmRepositorySyncPackagesAction,
  npmRepositorySyncAction,
} from 'src/actions';
import {
  NpmRemoteAPI,
  type NpmRemoteType,
  NpmRepositoryAPI,
  type NpmRepositoryType,
} from 'src/api';
import { PageWithTabs } from 'src/components';
import { Paths, formatPath } from 'src/paths';
import {
  getNpmRepositoryRemotes,
  lastSyncStatus,
  lastSynced,
  parsePulpIDFromURL,
  pluginRepositoryBasePath,
} from 'src/utilities';
import { DetailsTab } from './tab-details';
import { DistributionsTab } from './tab-distributions';

const NpmRepositoryDetail = PageWithTabs<
  NpmRepositoryType & { remoteObj?: NpmRemoteType; remoteObjs?: NpmRemoteType[] }
>({
  breadcrumbs: ({ name }) =>
    [
      { url: formatPath(Paths.npm.repository.list), name: t`Repositories` },
      { url: formatPath(Paths.npm.repository.detail, { name }), name },
    ].filter(Boolean),
  displayName: 'NpmRepositoryDetail',
  errorTitle: msg`Repository could not be displayed.`,
  headerActions: [
    npmRepositoryEditAction,
    npmRepositorySyncPackagesAction,
    npmRepositorySyncAction,
    npmRepositoryDeleteAction,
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
  listUrl: formatPath(Paths.npm.repository.list),
  query: ({ name }) =>
    NpmRepositoryAPI.list({ name, page_size: 1 })
      .then(({ data: { results } }) => results[0])
      .then((repository) => {
        if (!repository) {
          return Promise.reject({ response: { status: 404 } });
        }

        const err = (val) => (_e) => val;

        const selectedRemoteHrefs = getNpmRepositoryRemotes(repository);

        return Promise.all([
          pluginRepositoryBasePath(
            'npm',
            repository.name,
            repository.pulp_href,
          ).catch(err(null)),
          Promise.all(
            selectedRemoteHrefs.map((remoteHref) =>
              NpmRemoteAPI.get(parsePulpIDFromURL(remoteHref))
                .then(({ data }) => data)
                .catch(() => null),
            ),
          ),
        ]).then(([distroBasePath, remoteObjs]) => ({
          ...repository,
          distroBasePath,
          remoteObj:
            remoteObjs.find((remoteObj) => remoteObj?.pulp_href === repository.remote) ||
            null,
          remoteObjs: remoteObjs.filter(
            (remoteObj): remoteObj is NpmRemoteType => !!remoteObj,
          ),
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
        Paths.npm.repository.detail,
        { name },
        { tab: 'details' },
      ),
    },
    {
      active: tab === 'distributions',
      title: t`Distributions`,
      link: formatPath(
        Paths.npm.repository.detail,
        { name },
        { tab: 'distributions' },
      ),
    },
  ],
});

export default NpmRepositoryDetail;
