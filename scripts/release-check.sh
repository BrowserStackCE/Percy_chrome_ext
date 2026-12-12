#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STAGING_ROOT="$ROOT_DIR/.release-staging"
RUN_STAGE=""
KEEP_STAGE=0
STEP_NUMBER=0
TOTAL_STEPS=11
STEP_LABELS=()
STEP_RESULTS=()
FAILED=0

cleanup() {
  if [[ "$KEEP_STAGE" -eq 0 && -n "$RUN_STAGE" ]]; then
    case "$RUN_STAGE" in
      "$STAGING_ROOT"/release-check.*) rm -rf -- "$RUN_STAGE" ;;
      *) printf 'Refusing to clean unexpected staging path: %s\n' "$RUN_STAGE" >&2 ;;
    esac
  fi
}
trap cleanup EXIT

fail() {
  printf 'FAIL %s\n' "$*" >&2
  return 1
}

run_step() {
  local label="$1"
  shift
  STEP_NUMBER=$((STEP_NUMBER + 1))
  printf '\n[%d/%d] %s\n' "$STEP_NUMBER" "$TOTAL_STEPS" "$label"
  if "$@"; then
    STEP_LABELS+=("$label")
    STEP_RESULTS+=("PASS")
    printf '[%d/%d] %s  PASS\n' "$STEP_NUMBER" "$TOTAL_STEPS" "$label"
    return 0
  fi
  STEP_LABELS+=("$label")
  STEP_RESULTS+=("FAIL")
  printf '[%d/%d] %s  FAIL\n' "$STEP_NUMBER" "$TOTAL_STEPS" "$label" >&2
  FAILED=1
  return 1
}

repository_check() {
  local required
  for required in \
    go-backend/go.mod \
    go-backend/cmd/server/main.go \
    percy-local-manager-extension/package.json \
    percy-local-manager-extension/public/manifest.json \
    distribution/linux/Instruction.md \
    distribution/linux/server.sh \
    distribution/mac/Instructions.md \
    distribution/mac/server.sh \
    distribution/windows/Instructions.md \
    distribution/windows/server.bat \
    scripts/build-backend.sh \
    scripts/build-extension.sh \
    scripts/package-release.sh \
    scripts/release-check.sh; do
    [[ -e "$ROOT_DIR/$required" ]] || fail "Required repository file is missing: $required" || return 1
  done
  [[ -f "$ROOT_DIR/percy-local-manager-extension/package-lock.json" ]] || fail "Extension lockfile is missing." || return 1

  local branch commit status
  branch="$(git -C "$ROOT_DIR" branch --show-current)" || fail "Could not read the current Git branch." || return 1
  commit="$(git -C "$ROOT_DIR" rev-parse HEAD)" || fail "Could not read the current Git commit." || return 1
  status="$(git -C "$ROOT_DIR" status --porcelain)" || fail "Could not read Git working-tree status." || return 1
  printf 'Branch: %s\nCommit: %s\n' "${branch:-detached HEAD}" "$commit"
  if [[ -n "$status" ]]; then
    printf 'Working tree: has uncommitted changes (reported, not rejected).\n'
  else
    printf 'Working tree: clean.\n'
  fi
}

run_phase() {
  local script="$1"
  shift
  "$ROOT_DIR/scripts/$script" "$@" "$RUN_STAGE"
}

printf '========================================\n'
printf '       PERCY RELEASE READINESS\n'
printf '========================================\n'

mkdir -p "$STAGING_ROOT"
RUN_STAGE="$(mktemp -d "$STAGING_ROOT/release-check.XXXXXX")"
printf 'Staging this dry-run in: %s\n' "$RUN_STAGE"

if ! run_step "Repository structure and Git state" repository_check; then :; fi
if [[ "$FAILED" -eq 0 ]] && ! run_step "Go installation and version" run_phase build-backend.sh version; then :; fi
if [[ "$FAILED" -eq 0 ]] && ! run_step "Go formatting validation" run_phase build-backend.sh format; then :; fi
if [[ "$FAILED" -eq 0 ]] && ! run_step "Go unit tests" run_phase build-backend.sh test; then :; fi
if [[ "$FAILED" -eq 0 ]] && ! run_step "Go cross-platform compilation" run_phase build-backend.sh build; then :; fi
if [[ "$FAILED" -eq 0 ]] && ! run_step "Node/npm and extension dependencies" run_phase build-extension.sh dependencies; then :; fi
if [[ "$FAILED" -eq 0 ]] && ! run_step "Chrome extension production build" run_phase build-extension.sh build; then :; fi
if [[ "$FAILED" -eq 0 ]] && ! run_step "Extension manifest and assets" run_phase build-extension.sh validate; then :; fi
if [[ "$FAILED" -eq 0 ]] && ! run_step "OS instructions and distribution assembly" run_phase package-release.sh assemble; then :; fi
if [[ "$FAILED" -eq 0 ]] && ! run_step "ZIP integrity and package contents" run_phase package-release.sh zip; then :; fi
if [[ "$FAILED" -eq 0 ]] && ! run_step "SHA256 checksum generation" run_phase package-release.sh checksums; then :; fi

printf '\n========================================\n'
printf '             CHECK SUMMARY\n'
printf '========================================\n'
for index in "${!STEP_LABELS[@]}"; do
  printf '%-48s %s\n' "${STEP_LABELS[$index]}" "${STEP_RESULTS[$index]}"
done

if [[ "$FAILED" -ne 0 ]]; then
  printf '\nRELEASE NOT READY: a mandatory check failed. No publishing, tag, branch, or push operation was performed.\n' >&2
  exit 1
fi

KEEP_STAGE=1
printf '\n========================================\n'
printf '             RELEASE READY\n'
printf '========================================\n'
printf '\nGenerated packages:\n'
printf '  %s/artifacts/percy-linux.zip\n' "$RUN_STAGE"
printf '  %s/artifacts/percy-mac.zip\n' "$RUN_STAGE"
printf '  %s/artifacts/percy-windows.zip\n' "$RUN_STAGE"
printf '  %s/artifacts/percy-chrome-extension.zip\n' "$RUN_STAGE"
printf '  %s/artifacts/SHA256SUMS\n' "$RUN_STAGE"
printf '\nAll mandatory local checks passed. Safe to raise a Pull Request.\n'
