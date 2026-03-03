import { t } from '@lingui/core/macro';
import { Link } from 'react-router';
import { type NpmRemoteType, type NpmRepositoryType } from 'src/api';
import { CopyURL, Details, PulpLabels } from 'src/components';
import { Paths, formatPath } from 'src/paths';
import { getRepoURL } from 'src/utilities';

interface TabProps {
  item: NpmRepositoryType & {
    distroBasePath?: string;
    remoteObj?: NpmRemoteType;
  };
  actionContext: { addAlert: (alert) => void; state: { params } };
}

export const DetailsTab = ({ item }: TabProps) => (
  <Details
    fields={[
      { label: t`Repository name`, value: item?.name },
      { label: t`Description`, value: item?.description || t`None` },
      {
        label: t`Retained version count`,
        value: item?.retain_repo_versions ?? t`All`,
      },
      {
        label: t`Repository URL`,
        value: item?.distroBasePath ? (
          <CopyURL url={getRepoURL(item.distroBasePath)} />
        ) : (
          '---'
        ),
      },
      {
        label: t`Labels`,
        value: <PulpLabels labels={item?.pulp_labels} />,
      },
      {
        label: t`Remote`,
        value: item?.remoteObj ? (
          <Link
            to={formatPath(Paths.npm.remote.detail, {
              name: item?.remoteObj.name,
            })}
          >
            {item?.remoteObj.name}
          </Link>
        ) : (
          t`None`
        ),
      },
    ]}
  />
);
