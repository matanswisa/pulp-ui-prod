import { config } from 'src/ui-config';
import { parsePulpResource } from 'src/utilities';
import { ModelToApi } from 'src/utilities';

export function getDistroURL(distribution) {
  if (!distribution) {
    return null;
  }

  const resource = parsePulpResource(
    distribution.prn ? distribution.prn : distribution.pulp_href,
  );
  let getURL = (data) => data.base_url;
  if (resource) {
    const api = ModelToApi[resource.model];
    if (api && api.url) {
      getURL = api.url;
    }
  }

  let url = getURL(distribution);

  // If URL is relative (starts with /), add the host
  if (url && url.startsWith('/')) {
    url = `${window.location.origin}${url}`;
  }

  return url;
}

// Returns the content URL for a specific distribution base path
// Pulp content is served at /pulp/content/, not /pulp/api/v3/content/
export function getRepoURL(distribution_base_path) {
  const host = window.location.origin;

  return `${host}/pulp/content/${distribution_base_path}/`;
}

// returns the server name for (protocol-less) container urls
// url/image, url/image:tag, url/image@digest (including sha256: prefix)
export function getContainersURL({
  name,
  tag,
  digest,
}: {
  name: string;
  tag?: string;
  digest?: string;
}) {
  const host = window.location.host;

  return `${host}/${name}${tag ? `:${tag}` : ''}${
    digest && !tag ? `@${digest}` : ''
  }`;
}
