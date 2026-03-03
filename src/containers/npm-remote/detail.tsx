import { msg, t } from '@lingui/core/macro';
import { npmRemoteDeleteAction, npmRemoteEditAction } from 'src/actions';
import { NpmRemoteAPI, type NpmRemoteType } from 'src/api';
import { PageWithTabs } from 'src/components';
import { Paths, formatPath } from 'src/paths';
import { DetailsTab } from './tab-details';

const NpmRemoteDetail = PageWithTabs<NpmRemoteType>({
  breadcrumbs: ({ name }) =>
    [
      { url: formatPath(Paths.npm.remote.list), name: t`Remotes` },
      { url: formatPath(Paths.npm.remote.detail, { name }), name },
    ].filter(Boolean),
  displayName: 'NpmRemoteDetail',
  errorTitle: msg`Remote could not be displayed.`,
  headerActions: [npmRemoteEditAction, npmRemoteDeleteAction],
  listUrl: formatPath(Paths.npm.remote.list),
  query: ({ name }) =>
    NpmRemoteAPI.list({ name })
      .then(({ data: { results } }) => results[0])
      .then(
        (remote) => remote || Promise.reject({ response: { status: 404 } }),
      ),
  renderTab: (tab, item, actionContext) =>
    ({
      details: <DetailsTab item={item} actionContext={actionContext} />,
    })[tab],
  tabs: (tab, name) => [
    {
      active: tab === 'details',
      title: t`Details`,
      link: formatPath(
        Paths.npm.remote.detail,
        { name },
        { tab: 'details' },
      ),
    },
  ],
});

export default NpmRemoteDetail;
