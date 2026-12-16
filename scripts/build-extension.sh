#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
EXTENSION_DIR="$ROOT_DIR/percy-local-manager-extension"
SHARED_RUNNER_SRC="$ROOT_DIR/go-backend/internal/runtime/runnerjs/src"
PHASE="${1:-all}"
STAGING_DIR="${2:-}"

fail() {
  printf 'FAIL %s\n' "$*" >&2
  exit 1
}

require_stage() {
  [[ -n "$STAGING_DIR" ]] || fail "Pass a staging directory as the second argument."
}

prepare_workspace() {
  require_stage
  command -v node >/dev/null 2>&1 || fail "Node.js is not installed or is not on PATH."
  command -v npm >/dev/null 2>&1 || fail "npm is not installed or is not on PATH."
  [[ -f "$EXTENSION_DIR/package.json" ]] || fail "Extension package.json not found."

  local workspace="$STAGING_DIR/extension-build"
  if [[ ! -d "$workspace" ]]; then
    mkdir -p "$workspace/percy-local-manager-extension"
    tar -C "$EXTENSION_DIR" \
      --exclude=node_modules \
      --exclude=dist \
      --exclude='*.tsbuildinfo' \
      --exclude=.DS_Store \
      -cf - . | tar -C "$workspace/percy-local-manager-extension" -xf -
    mkdir -p "$workspace/go-backend/internal/runtime/runnerjs/src"
    cp "$SHARED_RUNNER_SRC/domSerializer.js" \
      "$SHARED_RUNNER_SRC/domSerializer.d.ts" \
      "$SHARED_RUNNER_SRC/snapshotConstants.js" \
      "$SHARED_RUNNER_SRC/snapshotConstants.d.ts" \
      "$workspace/go-backend/internal/runtime/runnerjs/src/"
  fi
  [[ -f "$workspace/percy-local-manager-extension/package.json" ]] || fail "Staged extension source is incomplete."
  printf 'Node.js %s; npm %s\n' "$(node --version)" "$(npm --version)"
}

install_dependencies() {
  local workspace="$1"
  local source="$workspace/percy-local-manager-extension"
  if [[ -f "$EXTENSION_DIR/package-lock.json" ]] \
    && git -C "$ROOT_DIR" ls-files --error-unmatch -- percy-local-manager-extension/package-lock.json >/dev/null 2>&1; then
    cp "$EXTENSION_DIR/package-lock.json" "$source/package-lock.json"
    (cd "$source" && npm ci --legacy-peer-deps)
    printf 'PASS Extension dependencies installed from committed package-lock.json with npm ci.\n'
  else
    printf 'NOTICE No committed package-lock.json; using npm install --legacy-peer-deps.\n'
    (cd "$source" && npm install --legacy-peer-deps)
    printf 'PASS Extension dependencies installed with npm install.\n'
  fi
}

build_extension() {
  require_stage
  local workspace="$1"
  local source="$workspace/percy-local-manager-extension"
  (cd "$source" && npm run build)
  [[ -d "$source/dist" ]] || fail "Extension build did not create dist/."

  local output="$STAGING_DIR/percy-local-manager-extension"
  [[ ! -e "$output" ]] || fail "Refusing to overwrite existing extension staging output: $output"
  mkdir -p "$output"
  cp -R "$source/dist/." "$output/"
  [[ -s "$output/manifest.json" ]] || fail "Production extension manifest was not copied."
  printf 'PASS Extension production build copied to %s\n' "$output"
}

validate_extension() {
  require_stage
  local extension="$STAGING_DIR/percy-local-manager-extension"
  [[ -d "$extension" ]] || fail "Staged production extension directory not found: $extension"
  node - "$extension" <<'NODE'
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(process.argv[2]);
const manifestPath = path.join(root, 'manifest.json');
if (!fs.existsSync(manifestPath)) throw new Error(`Missing manifest: ${manifestPath}`);

let manifest;
try {
  manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
} catch (error) {
  throw new Error(`Invalid manifest.json: ${error.message}`);
}
if (manifest.manifest_version !== 3) throw new Error('Expected a Manifest V3 extension.');

const references = [];
const add = (value) => {
  if (typeof value === 'string') references.push(value);
  else if (value && typeof value === 'object') Object.values(value).forEach(add);
};
add(manifest.action?.default_popup);
add(manifest.action?.default_icon);
add(manifest.background?.service_worker);
add(manifest.content_scripts?.flatMap((script) => [...(script.js ?? []), ...(script.css ?? [])]));
add(manifest.icons);
add(manifest.options_page);
add(manifest.options_ui?.page);
add(manifest.devtools_page);
add(manifest.chrome_url_overrides);
add(manifest.web_accessible_resources?.flatMap((entry) => entry.resources ?? []));

const files = [];
function walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(absolute);
    else files.push(path.relative(root, absolute).split(path.sep).join('/'));
  }
}
walk(root);

for (const reference of references) {
  if (reference.startsWith('/') || reference.split('/').includes('..')) {
    throw new Error(`Unsafe manifest resource path: ${reference}`);
  }
  const expression = new RegExp(`^${reference.split('').map((character) => {
    if (character === '*') return '.*';
    if (character === '?') return '.';
    return character.replace(/[|\\{}()[\]^$+?.]/g, '\\$&');
  }).join('')}$`);
  if (!files.some((file) => expression.test(file))) {
    throw new Error(`Manifest resource does not exist in dist/: ${reference}`);
  }
}

for (const required of ['index.html', 'help.html']) {
  if (!fs.statSync(path.join(root, required), { throwIfNoEntry: false })?.isFile()) {
    throw new Error(`Required production extension asset is missing: ${required}`);
  }
}
if (!manifest.icons || !Object.keys(manifest.icons).length) throw new Error('Manifest icon declarations are missing.');
const screenshotDir = path.join(root, 'help', 'screenshots');
if (!fs.existsSync(screenshotDir) || !fs.readdirSync(screenshotDir).some((file) => file.endsWith('.png'))) {
  throw new Error('Help screenshots are missing from the production extension.');
}
if (files.some((file) => file.split('/').includes('node_modules'))) {
  throw new Error('Development dependencies must not be included in the extension package.');
}
console.log(`PASS Manifest V3 and ${references.length} manifest resource references validated.`);
console.log(`PASS Required popup, help documentation, ${fs.readdirSync(screenshotDir).length} help assets, and icons found.`);
NODE
}

case "$PHASE" in
  dependencies)
    prepare_workspace
    install_dependencies "$STAGING_DIR/extension-build"
    ;;
  build)
    [[ -d "$STAGING_DIR/extension-build/percy-local-manager-extension/node_modules" ]] || fail "Extension dependencies are not installed; run the dependencies phase first."
    build_extension "$STAGING_DIR/extension-build"
    ;;
  validate)
    validate_extension
    ;;
  all)
    prepare_workspace
    install_dependencies "$STAGING_DIR/extension-build"
    build_extension "$STAGING_DIR/extension-build"
    validate_extension
    ;;
  *)
    fail "Unknown phase '$PHASE'. Use dependencies, build, validate, or all."
    ;;
esac
