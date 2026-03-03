import { t } from '@lingui/core/macro';
import { type NpmRemoteType } from 'src/api';
import { CopyURL, Details, LazyRepositories } from 'src/components';

interface TabProps {
  item: NpmRemoteType;
  actionContext: object;
}

export const DetailsTab = ({ item }: TabProps) => (
  <Details
    fields={[
      { label: t`Remote name`, value: item?.name },
      {
        label: t`URL`,
        value: <CopyURL url={item?.url} fallback />,
      },
      {
        label: t`Proxy URL`,
        value: <CopyURL url={item?.proxy_url} fallback />,
      },
      {
        label: t`TLS validation`,
        value: item?.tls_validation ? t`Enabled` : t`Disabled`,
      },
      {
        label: t`Download concurrency`,
        value: item?.download_concurrency ?? t`None`,
      },
      {
        label: t`Rate limit`,
        value: item?.rate_limit ?? t`None`,
      },
      {
        label: t`Repositories`,
        value: <LazyRepositories plugin='npm' remote_href={item?.pulp_href} />,
      },
    ]}
  />
);
