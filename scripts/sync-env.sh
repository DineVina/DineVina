#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_NAME="dev"
SECRET_PATH="/"
OUTPUT_FILE="$ROOT_DIR/.env"
EXAMPLE_FILE="$ROOT_DIR/.env.example"
PROFILE=""
MODE="pull"
FORCE=0

usage() {
  cat <<'EOF'
Usage: ./scripts/sync-env.sh [options]

Sync environment variables between Infisical and local .env.

Options:
  -e, --env <name>       Infisical environment: dev | prod (default: dev)
  -o, --output <path>    Target dotenv file (default: .env)
      --path <path>      Infisical folder path (default: /)
      --profile <name>   Infisical CLI profile override
      --push             Push non-empty keys from target dotenv file to Infisical
      --check            Compare local dotenv keys against .env.example (values hidden)
      --force            Overwrite target dotenv even if remote environment has 0 secrets
  -h, --help             Show this help
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    -e|--env)
      ENV_NAME="${2:?Missing value for $1}"
      shift 2
      ;;
    -o|--output)
      OUTPUT_FILE="${2:?Missing value for $1}"
      shift 2
      ;;
    --path)
      SECRET_PATH="${2:?Missing value for $1}"
      shift 2
      ;;
    --profile)
      PROFILE="${2:?Missing value for $1}"
      shift 2
      ;;
    --push)
      MODE="push"
      shift
      ;;
    --check)
      MODE="check"
      shift
      ;;
    --force)
      FORCE=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

if [[ "$OUTPUT_FILE" != /* ]]; then
  OUTPUT_FILE="$ROOT_DIR/$OUTPUT_FILE"
fi

extract_keys() {
  local file="$1"
  [[ -f "$file" ]] || return 0
  awk -F= '/^[[:space:]]*[A-Za-z_][A-Za-z0-9_]*=/{sub(/^[[:space:]]+/, "", $1); print $1}' "$file" | sort -u
}

check_keys() {
  if [[ ! -f "$OUTPUT_FILE" ]]; then
    echo "Missing file: $OUTPUT_FILE" >&2
    return 1
  fi
  if [[ ! -f "$EXAMPLE_FILE" ]]; then
    echo "Keys in $OUTPUT_FILE: $(extract_keys "$OUTPUT_FILE" | wc -l)"
    return 0
  fi

  local missing=0
  local key
  while IFS= read -r key; do
    if ! grep -Eq "^[[:space:]]*${key}=" "$OUTPUT_FILE"; then
      echo "Missing key in $(basename "$OUTPUT_FILE"): $key"
      missing=$((missing + 1))
    fi
  done < <(extract_keys "$EXAMPLE_FILE")

  if [[ "$missing" -eq 0 ]]; then
    echo "OK: $(basename "$OUTPUT_FILE") contains all keys listed in .env.example."
  else
    echo "Found $missing missing key(s) compared to .env.example."
    return 1
  fi
}

if [[ "$MODE" == "check" ]]; then
  check_keys
  exit $?
fi

if ! command -v infisical >/dev/null 2>&1; then
  echo "Error: infisical CLI is not installed. See https://infisical.com/docs/cli/overview" >&2
  exit 1
fi

PROFILE_ARGS=()
if [[ -n "$PROFILE" ]]; then
  PROFILE_ARGS=(--profile "$PROFILE")
fi

cd "$ROOT_DIR"

if [[ "$MODE" == "push" ]]; then
  if [[ ! -f "$OUTPUT_FILE" ]]; then
    echo "Error: $OUTPUT_FILE does not exist." >&2
    exit 1
  fi
  TMP_PUSH="$(mktemp)"
  trap 'rm -f "$TMP_PUSH"' EXIT
  chmod 600 "$TMP_PUSH"
  grep -E '^[[:space:]]*[A-Za-z_][A-Za-z0-9_]*=.+' "$OUTPUT_FILE" > "$TMP_PUSH" || true
  PUSH_COUNT="$(extract_keys "$TMP_PUSH" | wc -l)"
  if [[ "$PUSH_COUNT" -eq 0 ]]; then
    echo "No non-empty KEY=VALUE entries found in $OUTPUT_FILE." >&2
    exit 1
  fi
  infisical secrets-manager secrets set \
    --file "$TMP_PUSH" \
    --env "$ENV_NAME" \
    --path "$SECRET_PATH" \
    --silent \
    "${PROFILE_ARGS[@]}" >/dev/null
  echo "Pushed $PUSH_COUNT secret(s) to Infisical (env=$ENV_NAME, path=$SECRET_PATH)."
  exit 0
fi

TMP_PULL="$(mktemp)"
trap 'rm -f "$TMP_PULL"' EXIT
chmod 600 "$TMP_PULL"

infisical secrets-manager secrets export \
  --env "$ENV_NAME" \
  --path "$SECRET_PATH" \
  --format dotenv \
  --output-file "$TMP_PULL" \
  --silent \
  "${PROFILE_ARGS[@]}"

PULLED_COUNT="$(extract_keys "$TMP_PULL" | wc -l)"
if [[ "$PULLED_COUNT" -eq 0 && -s "$OUTPUT_FILE" && "$FORCE" -ne 1 ]]; then
  echo "Infisical returned 0 secrets for env=$ENV_NAME (path=$SECRET_PATH)." >&2
  echo "Keeping existing $OUTPUT_FILE unchanged (pass --force to overwrite)." >&2
  exit 1
fi

if [[ -f "$OUTPUT_FILE" ]] && ! cmp -s "$OUTPUT_FILE" "$TMP_PULL"; then
  cp "$OUTPUT_FILE" "${OUTPUT_FILE}.bak"
  chmod 600 "${OUTPUT_FILE}.bak"
  echo "Backed up previous $(basename "$OUTPUT_FILE") to $(basename "${OUTPUT_FILE}.bak")."
fi

mv "$TMP_PULL" "$OUTPUT_FILE"
chmod 600 "$OUTPUT_FILE"
echo "Synced $PULLED_COUNT secret(s) from Infisical (env=$ENV_NAME, path=$SECRET_PATH) -> $(basename "$OUTPUT_FILE")."
check_keys || true
