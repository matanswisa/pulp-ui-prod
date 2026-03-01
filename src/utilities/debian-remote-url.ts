const trimSlashes = (value: string) => value.replace(/^\/+|\/+$/g, '');

const firstValue = (value?: string) =>
  (value || '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean)[0];

export const buildDebianRemoteSourceURL = ({
  url,
  distributions,
  components,
}: {
  url?: string;
  distributions?: string;
  components?: string;
}) => {
  const base = (url || '').replace(/\/+$/, '');

  if (!base) {
    return '';
  }

  const distribution = firstValue(distributions);
  const component = firstValue(components);

  if (!distribution) {
    return `${base}/`;
  }

  const distPath = trimSlashes(distribution);
  const componentPath = component ? `${trimSlashes(component)}/` : '';

  return `${base}/dists/${distPath}/${componentPath}`;
};

