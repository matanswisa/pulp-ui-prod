#!/usr/bin/env bash
set -euo pipefail

SCRIPT_NAME="$(basename "$0")"

usage() {
  cat <<'EOF'
Bootstrap an Ubuntu/Debian client to use a signed Pulp APT repository.

This script must run with root privileges.

Examples:
  sudo ./pulp-apt-bootstrap.sh \
    --deb-line "deb [signed-by=/etc/apt/keyrings/pulp-repo-signing.gpg] http://172.16.111.202:8002/pulp/content/jammy-sign-test1/ jammy main"

The default behavior auto-downloads the public key from:
  <repo-origin>/scripts/pulp-repo-signing.asc
and (if present) auto-loads fingerprint from:
  <repo-origin>/scripts/pulp-repo-signing.fingerprint

  sudo ./pulp-apt-bootstrap.sh \
    --deb-line "deb [signed-by=/etc/apt/keyrings/pulp-repo-signing.gpg] http://172.16.111.202:8002/pulp/content/jammy-sign-test1/ jammy main" \
    --signing-service-url "http://172.16.111.202:8002/pulp/api/v3/signing-services/<id>/" \
    --api-user "<pulp-user>" \
    --api-password "<pulp-password>" \
    --fingerprint "F4AD0CE6E475B02DD29170EBF7222DCDDDF94AE9"

Options:
  --deb-line VALUE             Required. Full 'deb ...' APT source line.
  --public-key-url URL         URL to armored public key text.
  --public-key-file PATH       Local path to armored public key text.
  --signing-service-url URL    Pulp signing-service endpoint returning JSON with 'public_key'.
  --api-user USER              Basic auth username for URL fetch.
  --api-password PASSWORD      Basic auth password for URL fetch.
  --fingerprint HEX            Optional but recommended key fingerprint validation.
  --keyring-path PATH          Override keyring path. Default: signed-by value in deb line.
  --list-path PATH             Source list file path. Default: /etc/apt/sources.list.d/pulp.list
  --auto-key-url URL           Auto key URL when keyring is missing.
                               Default: <repo-origin>/scripts/pulp-repo-signing.asc
  --auto-fingerprint-url URL   Auto fingerprint URL (optional).
                               Default: <repo-origin>/scripts/pulp-repo-signing.fingerprint
  --skip-apt-update            Skip 'apt-get update' at the end.
  -h, --help                   Show this help.
EOF
}

info() {
  printf '[%s] %s\n' "$SCRIPT_NAME" "$*"
}

die() {
  printf '[%s] ERROR: %s\n' "$SCRIPT_NAME" "$*" >&2
  exit 1
}

need_root() {
  if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
    die "Run with sudo or as root."
  fi
}

need_command() {
  local cmd="$1"
  command -v "$cmd" >/dev/null 2>&1 || die "Required command not found: $cmd"
}

normalize_fingerprint() {
  printf '%s' "$1" | tr -d '[:space:]' | tr '[:lower:]' '[:upper:]'
}

extract_deb_line() {
  local raw="$1"
  local parsed
  parsed="$(printf '%s\n' "$raw" | awk '
    /^[[:space:]]*#/ {next}
    /^[[:space:]]*deb[[:space:]]/ {
      sub(/^[[:space:]]+/, "", $0);
      print $0;
      exit;
    }
  ')"
  [[ -n "$parsed" ]] || die "Could not parse a valid 'deb ...' line."
  printf '%s\n' "$parsed"
}

extract_signed_by() {
  local deb_line="$1"
  printf '%s\n' "$deb_line" | sed -nE 's#.*signed-by=([^] ,]+).*#\1#p'
}

extract_repo_url() {
  local deb_line="$1"
  printf '%s\n' "$deb_line" | awk '{for(i=1;i<=NF;i++){if($i ~ /^https?:\/\//){print $i; exit}}}'
}

keyring_has_fingerprint() {
  local keyring="$1"
  local fingerprint="$2"
  gpg --show-keys --with-colons "$keyring" 2>/dev/null \
    | awk -F: '$1=="fpr"{print toupper($10)}' \
    | grep -Fxq "$fingerprint"
}

http_get() {
  local url="$1"

  if command -v curl >/dev/null 2>&1; then
    local curl_args=("-fsSL")
    if [[ -n "${API_USER}" || -n "${API_PASSWORD}" ]]; then
      curl_args+=("-u" "${API_USER}:${API_PASSWORD}")
    fi
    curl "${curl_args[@]}" "$url"
    return 0
  fi

  if command -v wget >/dev/null 2>&1; then
    local wget_args=("-qO-")
    if [[ -n "${API_USER}" || -n "${API_PASSWORD}" ]]; then
      wget_args+=("--user=${API_USER}" "--password=${API_PASSWORD}")
    fi
    wget "${wget_args[@]}" "$url"
    return 0
  fi

  die "Neither curl nor wget is installed."
}

DEB_LINE_INPUT=""
DEB_LINE=""
PUBLIC_KEY_URL=""
PUBLIC_KEY_FILE=""
SIGNING_SERVICE_URL=""
API_USER=""
API_PASSWORD=""
FINGERPRINT=""
KEYRING_PATH=""
LIST_PATH="/etc/apt/sources.list.d/pulp.list"
AUTO_KEY_URL=""
AUTO_FINGERPRINT_URL=""
RUN_APT_UPDATE="1"

while (($# > 0)); do
  case "$1" in
    --deb-line)
      DEB_LINE_INPUT="${2:-}"
      shift 2
      ;;
    --public-key-url)
      PUBLIC_KEY_URL="${2:-}"
      shift 2
      ;;
    --public-key-file)
      PUBLIC_KEY_FILE="${2:-}"
      shift 2
      ;;
    --signing-service-url)
      SIGNING_SERVICE_URL="${2:-}"
      shift 2
      ;;
    --api-user)
      API_USER="${2:-}"
      shift 2
      ;;
    --api-password)
      API_PASSWORD="${2:-}"
      shift 2
      ;;
    --fingerprint)
      FINGERPRINT="${2:-}"
      shift 2
      ;;
    --keyring-path)
      KEYRING_PATH="${2:-}"
      shift 2
      ;;
    --list-path)
      LIST_PATH="${2:-}"
      shift 2
      ;;
    --auto-key-url)
      AUTO_KEY_URL="${2:-}"
      shift 2
      ;;
    --auto-fingerprint-url)
      AUTO_FINGERPRINT_URL="${2:-}"
      shift 2
      ;;
    --skip-apt-update)
      RUN_APT_UPDATE="0"
      shift 1
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      die "Unknown argument: $1 (use --help)"
      ;;
  esac
done

need_root
need_command gpg

[[ -n "$DEB_LINE_INPUT" ]] || die "Missing --deb-line"
DEB_LINE="$(extract_deb_line "$DEB_LINE_INPUT")"

if [[ "$DEB_LINE" =~ ^deb[[:space:]] ]]; then
  :
else
  die "Invalid deb line: $DEB_LINE"
fi

SIGNED_BY_FROM_LINE="$(extract_signed_by "$DEB_LINE")"
if [[ -z "$KEYRING_PATH" ]]; then
  KEYRING_PATH="$SIGNED_BY_FROM_LINE"
fi

[[ -n "$KEYRING_PATH" ]] || die "The deb line must include [signed-by=...], or pass --keyring-path."

if [[ -n "$SIGNED_BY_FROM_LINE" && "$SIGNED_BY_FROM_LINE" != "$KEYRING_PATH" ]]; then
  die "signed-by path in deb line ($SIGNED_BY_FROM_LINE) does not match --keyring-path ($KEYRING_PATH)."
fi

REPO_URL="$(extract_repo_url "$DEB_LINE")"
[[ -n "$REPO_URL" ]] || die "Could not parse repository URL from deb line."
REPO_ORIGIN="$(printf '%s\n' "$REPO_URL" | sed -nE 's#^(https?://[^/]+).*#\1#p')"
[[ -n "$REPO_ORIGIN" ]] || die "Could not parse repository origin from URL: $REPO_URL"

if [[ -z "$AUTO_KEY_URL" ]]; then
  AUTO_KEY_URL="${REPO_ORIGIN}/scripts/pulp-repo-signing.asc"
fi

if [[ -z "$AUTO_FINGERPRINT_URL" ]]; then
  AUTO_FINGERPRINT_URL="${REPO_ORIGIN}/scripts/pulp-repo-signing.fingerprint"
fi

if [[ -n "$PUBLIC_KEY_URL" && -n "$PUBLIC_KEY_FILE" ]]; then
  die "Use either --public-key-url or --public-key-file, not both."
fi

if [[ -n "$SIGNING_SERVICE_URL" && ( -n "$PUBLIC_KEY_URL" || -n "$PUBLIC_KEY_FILE" ) ]]; then
  die "Use --signing-service-url alone, or use --public-key-url/--public-key-file."
fi

if [[ ( -n "$API_USER" && -z "$API_PASSWORD" ) || ( -z "$API_USER" && -n "$API_PASSWORD" ) ]]; then
  die "When using basic auth, pass both --api-user and --api-password."
fi

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

KEY_ASC="$TMP_DIR/public-key.asc"
KEY_SOURCE_SET="0"

if [[ -n "$PUBLIC_KEY_FILE" ]]; then
  [[ -r "$PUBLIC_KEY_FILE" ]] || die "Public key file is not readable: $PUBLIC_KEY_FILE"
  cp "$PUBLIC_KEY_FILE" "$KEY_ASC"
  KEY_SOURCE_SET="1"
fi

if [[ -n "$PUBLIC_KEY_URL" ]]; then
  info "Downloading public key from URL..."
  http_get "$PUBLIC_KEY_URL" > "$KEY_ASC"
  KEY_SOURCE_SET="1"
fi

if [[ -n "$SIGNING_SERVICE_URL" ]]; then
  need_command python3
  info "Downloading key from signing-service endpoint..."
  SIGNING_JSON="$TMP_DIR/signing-service.json"
  http_get "$SIGNING_SERVICE_URL" > "$SIGNING_JSON"

  if ! python3 - "$SIGNING_JSON" "$KEY_ASC" <<'PY'
import json
import sys

json_path = sys.argv[1]
key_path = sys.argv[2]

with open(json_path, encoding="utf-8") as f:
    payload = json.load(f)

public_key = payload.get("public_key")
if not isinstance(public_key, str) or "BEGIN PGP PUBLIC KEY BLOCK" not in public_key:
    raise SystemExit("Invalid signing-service response: missing public_key")

with open(key_path, "w", encoding="utf-8") as out:
    out.write(public_key.strip() + "\n")
PY
  then
    die "Could not parse public_key from signing-service response."
  fi

  if [[ -z "$FINGERPRINT" ]]; then
    FINGERPRINT="$(python3 - "$SIGNING_JSON" <<'PY'
import json
import sys

with open(sys.argv[1], encoding="utf-8") as f:
    payload = json.load(f)

print(payload.get("pubkey_fingerprint", ""))
PY
)" || die "Could not parse pubkey_fingerprint from signing-service response."
    if [[ -n "$FINGERPRINT" ]]; then
      info "Using fingerprint from signing-service response: $FINGERPRINT"
    fi
  fi
  KEY_SOURCE_SET="1"
fi

install -d -m 0755 "$(dirname "$KEYRING_PATH")"

if [[ -z "$FINGERPRINT" ]]; then
  AUTO_FPR_RAW="$(http_get "$AUTO_FINGERPRINT_URL" 2>/dev/null || true)"
  AUTO_FPR_CLEAN="$(normalize_fingerprint "$AUTO_FPR_RAW")"
  if [[ "$AUTO_FPR_CLEAN" =~ ^[0-9A-F]{40}$ ]]; then
    FINGERPRINT="$AUTO_FPR_CLEAN"
    info "Using fingerprint from: $AUTO_FINGERPRINT_URL"
  fi
fi

EXPECTED_FINGERPRINT=""
if [[ -n "$FINGERPRINT" ]]; then
  EXPECTED_FINGERPRINT="$(normalize_fingerprint "$FINGERPRINT")"
fi

if [[ "$KEY_SOURCE_SET" != "1" ]]; then
  if [[ -f "$KEYRING_PATH" ]]; then
    if [[ -n "$EXPECTED_FINGERPRINT" ]]; then
      if keyring_has_fingerprint "$KEYRING_PATH" "$EXPECTED_FINGERPRINT"; then
        info "Using existing keyring: $KEYRING_PATH"
      else
        info "Existing keyring does not contain expected fingerprint $EXPECTED_FINGERPRINT. Refreshing from auto key URL..."
        if http_get "$AUTO_KEY_URL" > "$KEY_ASC"; then
          KEY_SOURCE_SET="1"
        else
          die "Could not download auto key from: $AUTO_KEY_URL. Provide --public-key-url or --signing-service-url."
        fi
      fi
    else
      info "Using existing keyring: $KEYRING_PATH"
    fi
  else
    info "No key source provided and keyring missing. Trying auto key URL: $AUTO_KEY_URL"
    if http_get "$AUTO_KEY_URL" > "$KEY_ASC"; then
      KEY_SOURCE_SET="1"
    else
      die "Could not download auto key from: $AUTO_KEY_URL. Provide --public-key-url or --signing-service-url."
    fi
  fi
fi

if [[ "$KEY_SOURCE_SET" == "1" ]]; then
  ACTUAL_FINGERPRINT="$(gpg --show-keys --with-colons "$KEY_ASC" | awk -F: '$1=="fpr"{print toupper($10); exit}')"
  [[ -n "$ACTUAL_FINGERPRINT" ]] || die "Could not read fingerprint from downloaded key."

  if [[ -n "$EXPECTED_FINGERPRINT" ]]; then
    if [[ "$ACTUAL_FINGERPRINT" != "$EXPECTED_FINGERPRINT" ]]; then
      die "Fingerprint mismatch. expected=$EXPECTED_FINGERPRINT actual=$ACTUAL_FINGERPRINT"
    fi
  else
    info "No fingerprint provided. Downloaded key fingerprint: $ACTUAL_FINGERPRINT"
  fi

  info "Installing keyring: $KEYRING_PATH"
  gpg --dearmor --yes --output "$KEYRING_PATH" "$KEY_ASC"
  chmod 0644 "$KEYRING_PATH"
fi

install -d -m 0755 "$(dirname "$LIST_PATH")"
{
  printf '# Managed by %s\n' "$SCRIPT_NAME"
  printf '%s\n' "$DEB_LINE"
} > "$LIST_PATH"
chmod 0644 "$LIST_PATH"
info "APT source written: $LIST_PATH"

if [[ "$RUN_APT_UPDATE" == "1" ]]; then
  info "Running apt-get update..."
  apt-get update
fi

info "Done."
