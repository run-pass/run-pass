#!/usr/bin/env bash
# Uploads the service account's private key, the only Google Wallet value that
# is secret. The service account email and class ID live in wrangler.toml.
set -euo pipefail

WORKER_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../cloudflare-worker" && pwd)"
SERVICE_ACCOUNT_JSON="${SERVICE_ACCOUNT_JSON:-}"
WRANGLER_ENV="${WRANGLER_ENV:-}"

if [[ ! -f "$SERVICE_ACCOUNT_JSON" ]]; then
  echo "Set SERVICE_ACCOUNT_JSON to your Google service account key JSON path." >&2
  exit 1
fi

# Resolve before changing directory, so relative paths keep working.
SERVICE_ACCOUNT_JSON="$(cd "$(dirname "$SERVICE_ACCOUNT_JSON")" && pwd)/$(basename "$SERVICE_ACCOUNT_JSON")"

private_key="$(
  node -e '
    const { private_key } = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))
    if (!private_key) throw new Error("no private_key in the service account JSON")
    process.stdout.write(private_key)
  ' "$SERVICE_ACCOUNT_JSON"
)"

cd "$WORKER_DIR"
printf '%s' "$private_key" |
  npx wrangler secret put GOOGLE_WALLET_SERVICE_ACCOUNT_PRIVATE_KEY --env "$WRANGLER_ENV"

echo "Uploaded GOOGLE_WALLET_SERVICE_ACCOUNT_PRIVATE_KEY to ${WRANGLER_ENV:-the top-level Worker}."
