import { t } from '@lingui/core/macro';
import { type PythonRemoteType } from 'src/api';
import { CopyURL, Details, LazyRepositories } from 'src/components';

interface TabProps {
  item: PythonRemoteType;
  actionContext: object;
}

const toText = (value?: string[] | string, emptyValue = t`None`) => {
  if (!value) {
    return emptyValue;
  }

  return Array.isArray(value) ? value.join(', ') || emptyValue : value;
};

export const DetailsTab = ({ item }: TabProps) => (
  <Details
    fields={[
      { label: t`Remote name`, value: item?.name },
      {
        label: t`URL`,
        value: <CopyURL url={item?.url} fallback />,
      },
      {
        label: t`Includes`,
        value: toText(item?.includes),
      },
      {
        label: t`Excludes`,
        value: toText(item?.excludes),
      },
      {
        label: t`Package types`,
        value: toText(item?.package_types),
      },
      {
        label: t`Exclude platforms`,
        value: toText(item?.exclude_platforms),
      },
      {
        label: t`Pre-releases`,
        value: item?.prereleases ? t`Enabled` : t`Disabled`,
      },
      {
        label: t`Provenance`,
        value: item?.provenance ? t`Enabled` : t`Disabled`,
      },
      {
        label: t`Keep latest packages`,
        value: item?.keep_latest_packages ?? 0,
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
        value: (
          <LazyRepositories plugin='python' remote_href={item?.pulp_href} />
        ),
      },
    ]}
  />
);
