import { t } from '@lingui/core/macro';
import { Link } from 'react-router';
import { type PythonRemoteType, type PythonRepositoryType } from 'src/api';
import { CopyURL, Details, PulpLabels } from 'src/components';
import { Paths, formatPath } from 'src/paths';
import { getRepoURL } from 'src/utilities';

interface TabProps {
  item: PythonRepositoryType & {
    distroBasePath?: string;
    remoteObj?: PythonRemoteType;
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
        label: t`Autopublish`,
        value: item?.autopublish ? t`Enabled` : t`Disabled`,
      },
      {
        label: t`Repository URL`,
        value: item?.distroBasePath ? (
          <CopyURL url={`${getRepoURL(item.distroBasePath)}simple/`} />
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
            to={formatPath(Paths.python.remote.detail, {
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
