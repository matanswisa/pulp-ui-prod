import { msg, t } from '@lingui/core/macro';
import { Td, Tr } from '@patternfly/react-table';
import { Link } from 'react-router';
import {
  npmRepositoryCreateAction,
  npmRepositoryDeleteAction,
  npmRepositoryEditAction,
  npmRepositorySyncPackagesAction,
  npmRepositorySyncAction,
} from 'src/actions';
import {
  NpmRemoteAPI,
  NpmRepositoryAPI,
  type NpmRepositoryType,
} from 'src/api';
import {
  DateComponent,
  ListItemActions,
  ListPage,
  PulpLabels,
} from 'src/components';
import { Paths, formatPath } from 'src/paths';
import {
  getNpmRepositoryRemotes,
  lastSyncStatus,
  lastSynced,
  NPM_SELECTED_REMOTES_LABEL,
  parsePulpIDFromURL,
} from 'src/utilities';

const listItemActions = [
  npmRepositoryEditAction,
  npmRepositorySyncPackagesAction,
  npmRepositorySyncAction,
  npmRepositoryDeleteAction,
];

const typeaheadQuery = ({ inputText, selectedFilter, setState }) => {
  if (selectedFilter !== 'remote') {
    return;
  }

  return NpmRemoteAPI.list({ name__icontains: inputText })
    .then(({ data: { results } }) =>
      results.map(({ name, pulp_href }) => ({ id: pulp_href, title: name })),
    )
    .then((remotes) => setState({ remotes }));
};

const NpmRepositoryList = ListPage<NpmRepositoryType>({
  defaultPageSize: 10,
  defaultSort: '-pulp_created',
  displayName: 'NpmRepositoryList',
  errorTitle: msg`Repositories could not be displayed.`,
  filterConfig: ({ state: { remotes } }) => [
    {
      id: 'name__icontains',
      title: t`Repository name`,
    },
    {
      id: 'pulp_label_select',
      title: t`Pulp label`,
    },
    {
      id: 'remote',
      title: t`Remote`,
      inputType: 'typeahead',
      options: [
        {
          id: 'null',
          title: t`None`,
        },
        ...(remotes || []),
      ],
    },
  ],
  headerActions: [npmRepositoryCreateAction],
  listItemActions,
  noDataButton: npmRepositoryCreateAction.button,
  noDataDescription: msg`Repositories will appear once created.`,
  noDataTitle: msg`No repositories yet`,
  query: ({ params }) => NpmRepositoryAPI.list(params),
  typeaheadQuery,
  renderTableRow(item: NpmRepositoryType, index: number, actionContext) {
    const { name, last_sync_task, pulp_created, pulp_href, pulp_labels } = item;
    const hasRemotes = getNpmRepositoryRemotes(item).length > 0;
    const visibleLabels = Object.fromEntries(
      Object.entries(pulp_labels || {}).filter(
        ([key]) => key !== NPM_SELECTED_REMOTES_LABEL,
      ),
    );

    const id = parsePulpIDFromURL(pulp_href);

    const kebabItems = listItemActions.map((action) =>
      action.dropdownItem({ ...item, id }, actionContext),
    );

    return (
      <Tr key={index}>
        <Td>
          <Link to={formatPath(Paths.npm.repository.detail, { name })}>
            {name}
          </Link>
        </Td>
        <Td>
          <PulpLabels labels={visibleLabels} />
        </Td>
        <Td>
          {!hasRemotes ? (
            t`no remote`
          ) : !last_sync_task ? (
            item.latest_version_href &&
            !item.latest_version_href.endsWith('/versions/0/') ? (
              t`synced`
            ) : (
              t`never synced`
            )
          ) : (
            <>
              {lastSyncStatus(item)} {lastSynced(item)}
            </>
          )}
        </Td>
        <Td>
          <DateComponent date={pulp_created} />
        </Td>
        <ListItemActions kebabItems={kebabItems} />
      </Tr>
    );
  },
  sortHeaders: [
    {
      title: msg`Repository name`,
      type: 'alpha',
      id: 'name',
    },
    {
      title: msg`Labels`,
      type: 'none',
      id: 'pulp_labels',
    },
    {
      title: msg`Sync status`,
      type: 'none',
      id: 'last_sync_task',
    },
    {
      title: msg`Created date`,
      type: 'numeric',
      id: 'pulp_created',
    },
  ],
  title: msg`Repositories`,
});

export default NpmRepositoryList;
