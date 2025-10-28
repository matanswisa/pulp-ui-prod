---
title: Dev Proxy and Debian Repo Utilities
tags: frontend,dev-proxy,debian,api
created: 2025-09-07
updated: 2025-09-07
---

**Change Summary**
- Dev proxy now respects `API_PROXY`, defaulting to `http://localhost:8080`.
- Added Debian repo utilities for distributions, components, architectures with optional basic auth.

**Files**
- `config/start.config.js`: proxy target via `API_PROXY`.
- `src/utilities/debian-repo-utils.ts`: new helper and fetch functions.

**Dev Proxy**
- **Target**: `const proxyTarget = process.env.API_PROXY || 'http://localhost:8080';`
- **Routes**: `/api/`, `/assets/`, `/auth/`, `/extensions/`, `/pulp/`, `/static/rest_framework/`, `/v2/`.
- **Why**: Switch backend in dev without editing config; avoids CORS.
- **Run**:
  - Bash/Zsh: `API_PROXY=http://localhost:24817 npm run start`
  - PowerShell: `$env:API_PROXY='http://localhost:24817'; npm run start`

**Why set API_PROXY**
- Purpose: point the dev UI at a non-default backend without code changes.
- Behavior: when unset, proxies to `http://localhost:8080` (default Pulp dev).
- When to use: backend on a different host/port (container, VM, tunnel, remote).
- Result: all dev requests to `/api/`, `/pulp/`, etc., are proxied to the target, sidestepping CORS.
- Shells: examples provided for Bash/Zsh and PowerShell; replace the URL/port as needed.

**Debian Utils**
- **Types**: `RepoTriplet`, `MirrorAuth`.
- **Helpers**: `normalizeBase()`, `withAuth()`.
- **Functions**:
  - `getDistributions(base, auth?)` → `string[]`
  - `getComponents(base, distribution, auth?)` → `string[]`
  - `getArchitectures(base, distribution, component, auth?)` → `string[]`
- **Notes**: Uses `PulpAPI`, 15s timeout, returns `[]` on non-array payloads, logs and rethrows errors.

**Example**
```ts
import { getDistributions, getComponents, getArchitectures } from 'src/utilities/debian-repo-utils';

const repoUrl = 'https://deb.example.org/debian';
const auth = { username: 'mirror_user', password: 'secret' };

const dists = await getDistributions(repoUrl, auth);
const comps = await getComponents(repoUrl, dists[0], auth);
const archs = await getArchitectures(repoUrl, dists[0], comps[0], auth);
```

**Verification**
- Start UI: `npm run start` (or set `API_PROXY=...` as needed).
- Confirm proxy: load `http://localhost:8002/` and verify API calls hit the configured target.
- Test utilities: call the functions in a component/container and check results render as expected.
