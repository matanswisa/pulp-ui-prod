# pulp-ui

A community driven UI for [Pulp](https://pulpproject.org/).

## How to run

### backend

You can follow the [pulp-oci-images quickstart](https://pulpproject.org/pulp-oci-images/docs/admin/tutorials/quickstart/),
TLDR:

#### setup:

```sh
mkdir -p ~/pulp-backend-oci/{settings/certs,pulp_storage,pgsql,containers}
cd ~/pulp-backend-oci/
echo "
CONTENT_ORIGIN='http://$(hostname):8080'
ANSIBLE_API_HOSTNAME='http://$(hostname):8080'
ANSIBLE_CONTENT_HOSTNAME='http://$(hostname):8080/pulp/content'
" >> settings/settings.py
```

#### run:

```sh
cd ~/pulp-backend-oci/
podman run --publish 8080:80 \
           --replace --name pulp \
           --volume "$(pwd)/settings":/etc/pulp \
           --volume "$(pwd)/pulp_storage":/var/lib/pulp \
           --volume "$(pwd)/pgsql":/var/lib/pgsql \
           --volume "$(pwd)/containers":/var/lib/containers \
           docker.io/pulp/pulp
```

#### check:

```sh
curl localhost:8080/pulp/api/v3/status/ | jq
```

or open http://localhost:8080/pulp/api/v3/status/

#### change password:

```sh
podman exec -it pulp pulpcore-manager reset-admin-password --password admin
```
```sh
docker exec -it compose-pulp_api-1 pulpcore-manager reset-admin-password --password admin
```

#### configure `pulp-cli`:

```sh
pip install pulp-cli[pygments]
pulp config create --username admin --base-url http://localhost:8080 --password admin

pulp --help
pulp user list
```

### frontend

```sh
npm install
npm run start
```

and open http://localhost:8002/ :tada: :)

If your API listens elsewhere, you can use `API_PROXY=http://elsewhere:12345 npm run start` instead.


## Debian Repository Features

This UI includes enhanced support for Pulp Deb (Debian/Ubuntu) repositories:

### One-Click Publish

The **Publish** button on repository list/detail pages automates the full APT workflow:
1. Syncs repository (if not already synced)
2. Creates a Publication
3. Creates/updates a Distribution
4. Displays ready-to-copy APT source line

### Smart APT Configuration

The Distributions tab shows auto-generated APT source lines with:
- Correct content URL (`/pulp/content/<base_path>/`)
- Distribution and component auto-filled from remote configuration

Example output:
```
# Add to /etc/apt/sources.list.d/pulp.list
deb [signed-by=/etc/apt/keyrings/pulp-repo-signing.gpg] http://localhost:8002/pulp/content/jammy-repo/ jammy main
```

### Client Bootstrap Script (No Manual Edits)

For Ubuntu/Debian clients that should consume your Pulp repo, this project includes:

- `static/scripts/pulp-apt-bootstrap.sh`

The script automates:

1. Installing/updating the keyring file
2. Writing `/etc/apt/sources.list.d/pulp.list`
3. Running `apt-get update`

The script must run as root (`sudo`).

You can run it directly from the UI host:

```sh
# Streamed execution (no chmod needed)
curl -fsSL http://172.16.111.202:8002/scripts/pulp-apt-bootstrap.sh | sudo bash -s -- \
  --deb-line "deb [signed-by=/etc/apt/keyrings/pulp-repo-signing.gpg] http://172.16.111.202:8002/pulp/content/yehuda-test-bionic-security-multiverser/ bionic-security multiverse"
```

If you download the file first, `chmod` is required:

```sh
wget -O pulp-apt-bootstrap.sh http://172.16.111.202:8002/scripts/pulp-apt-bootstrap.sh
chmod +x ./pulp-apt-bootstrap.sh
sudo ./pulp-apt-bootstrap.sh \
  --deb-line "deb [signed-by=/etc/apt/keyrings/pulp-repo-signing.gpg] http://172.16.111.202:8002/pulp/content/yehuda-test-bionic-security-multiverser/ bionic-security multiverse"
```

Notes:

- Script auto-downloads key from `<repo-origin>/scripts/pulp-repo-signing.asc`.
- If available, it also auto-loads fingerprint from `<repo-origin>/scripts/pulp-repo-signing.fingerprint`.
- For advanced cases, you can still use `--public-key-url`, `--public-key-file`, or `--signing-service-url`.

### Improved Sync Status

Repository list correctly shows sync status for repositories synced via CLI/API (not just UI).

### Files Modified for Debian Support

- `src/api/debian-publication.ts` - Publication API
- `src/actions/debian-repository-publish.tsx` - Publish action
- `src/containers/debian-repository/` - Repository UI components
- `src/utilities/get-repo-url.ts` - URL generation
- `src/utilities/repository-distro.ts` - Distribution lookup

## Misc

### post-build configuration

The UI builds produced by `npm run build` can be further configured by serving a `/pulp-ui-config.json` alongside the built UI.
(Note it has to be mapped at `/`, not just wherever `index.html` is served from.)

* `API_BASE_PATH` - defaults to `/pulp/api/v3/` - change when using domains or a different path
* `UI_BASE_PATH` - defaults to `/ui/` - change when only serving index in a subdirectory, or want different browser path prefix
* `UI_EXTERNAL_LOGIN_URI` - defaults to nothing - set to something like `/login/` when using an SSO
* `EXTRA_VERSION` - an extra version string to display in about modal



## JUST A TEST LINE ...
## & ANOTHER TEST LINE . ...

## TESTING SBOM
   
