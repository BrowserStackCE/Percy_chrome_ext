#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DISTRIBUTION_DIR="$ROOT_DIR/distribution"
PHASE="${1:-all}"
STAGING_DIR="${2:-}"

fail() {
  printf 'FAIL %s\n' "$*" >&2
  exit 1
}

require_stage() {
  [[ -n "$STAGING_DIR" ]] || fail "Pass a staging directory as the second argument."
}

validate_sources() {
  local source
  for source in \
    "$DISTRIBUTION_DIR/linux/Instruction.md" \
    "$DISTRIBUTION_DIR/linux/server.sh" \
    "$DISTRIBUTION_DIR/mac/Instructions.md" \
    "$DISTRIBUTION_DIR/mac/server.sh" \
    "$DISTRIBUTION_DIR/windows/Instructions.md" \
    "$DISTRIBUTION_DIR/windows/server.bat"; do
    [[ -s "$source" ]] || fail "Required distribution source is missing or empty: $source"
  done
  bash -n "$DISTRIBUTION_DIR/linux/server.sh"
  bash -n "$DISTRIBUTION_DIR/mac/server.sh"
  grep -Fq 'server-arm64' "$DISTRIBUTION_DIR/mac/server.sh" || fail "macOS launcher does not select server-arm64."
  grep -Fq 'server.exe' "$DISTRIBUTION_DIR/windows/server.bat" || fail "Windows launcher does not target server.exe."
  printf 'PASS OS-specific instructions and startup scripts validated.\n'
}

assemble_packages() {
  require_stage
  local backend="$STAGING_DIR/backend"
  local extension="$STAGING_DIR/percy-local-manager-extension"
  [[ -s "$backend/percy-linux/server" ]] || fail "Linux backend binary is missing."
  [[ -s "$backend/percy-mac/server" ]] || fail "Intel macOS backend binary is missing."
  [[ -s "$backend/percy-mac/server-arm64" ]] || fail "Apple Silicon backend binary is missing."
  [[ -s "$backend/percy-windows/server.exe" ]] || fail "Windows backend binary is missing."
  [[ -d "$extension" && -s "$extension/manifest.json" ]] || fail "Built Chrome extension is missing."

  local linux="$STAGING_DIR/percy-linux"
  local mac="$STAGING_DIR/percy-mac"
  local windows="$STAGING_DIR/percy-windows"
  for target in "$linux" "$mac" "$windows"; do
    [[ ! -e "$target" ]] || fail "Refusing to overwrite existing package staging directory: $target"
  done
  mkdir -p "$linux" "$mac" "$windows"
  cp "$backend/percy-linux/server" "$linux/server"
  cp "$DISTRIBUTION_DIR/linux/server.sh" "$DISTRIBUTION_DIR/linux/Instruction.md" "$linux/"
  cp "$backend/percy-mac/server" "$backend/percy-mac/server-arm64" "$mac/"
  cp "$DISTRIBUTION_DIR/mac/server.sh" "$DISTRIBUTION_DIR/mac/Instructions.md" "$mac/"
  cp "$backend/percy-windows/server.exe" "$DISTRIBUTION_DIR/windows/server.bat" \
    "$DISTRIBUTION_DIR/windows/Instructions.md" "$windows/"
  chmod +x "$linux/server" "$linux/server.sh" "$mac/server" "$mac/server-arm64" "$mac/server.sh"
  printf 'PASS Distribution assembled from staged binaries and distribution/ source files.\n'
}

create_archives() {
  require_stage
  command -v zip >/dev/null 2>&1 || fail "zip is required to create release packages."
  command -v unzip >/dev/null 2>&1 || fail "unzip is required to validate release packages."
  local artifacts="$STAGING_DIR/artifacts"
  mkdir -p "$artifacts"
  local name
  for name in percy-linux percy-mac percy-windows percy-local-manager-extension; do
    [[ -d "$STAGING_DIR/$name" ]] || fail "Package directory is missing: $STAGING_DIR/$name"
  done

  for pair in \
    "percy-linux:percy-linux.zip" \
    "percy-mac:percy-mac.zip" \
    "percy-windows:percy-windows.zip" \
    "percy-local-manager-extension:percy-chrome-extension.zip"; do
    local folder="${pair%%:*}"
    local archive="${pair#*:}"
    [[ ! -e "$artifacts/$archive" ]] || fail "Refusing to overwrite existing archive: $artifacts/$archive"
    (cd "$STAGING_DIR" && zip -rq "$artifacts/$archive" "$folder")
    unzip -tq "$artifacts/$archive" >/dev/null || fail "ZIP integrity check failed: $archive"
    local entries
    entries="$(unzip -Z1 "$artifacts/$archive")"
    [[ -n "$entries" ]] || fail "Archive is empty: $archive"
    if printf '%s\n' "$entries" | awk -v prefix="$folder/" 'index($0, prefix) != 1 { exit 1 }'; then
      :
    else
      fail "Archive contains an unexpected top-level path: $archive"
    fi
    printf 'PASS ZIP integrity and top-level folder: %s\n' "$archive"
  done
}

write_checksums() {
  require_stage
  local artifacts="$STAGING_DIR/artifacts"
  local checksum_tool=""
  if command -v shasum >/dev/null 2>&1; then
    checksum_tool="shasum"
  elif command -v sha256sum >/dev/null 2>&1; then
    checksum_tool="sha256sum"
  else
    fail "shasum or sha256sum is required to generate SHA256 checksums."
  fi
  (
    cd "$artifacts"
    for archive in percy-linux.zip percy-mac.zip percy-windows.zip percy-chrome-extension.zip; do
      [[ -s "$archive" ]] || fail "Cannot checksum missing or empty package: $archive"
    done
    if [[ "$checksum_tool" == "shasum" ]]; then
      shasum -a 256 percy-linux.zip percy-mac.zip percy-windows.zip percy-chrome-extension.zip > SHA256SUMS
    else
      sha256sum percy-linux.zip percy-mac.zip percy-windows.zip percy-chrome-extension.zip > SHA256SUMS
    fi
  )
  [[ "$(wc -l < "$artifacts/SHA256SUMS" | tr -d ' ')" == 4 ]] || fail "Expected four SHA256 checksum entries."
  (
    cd "$artifacts"
    if [[ "$checksum_tool" == "shasum" ]]; then
      shasum -a 256 -c SHA256SUMS
    else
      sha256sum -c SHA256SUMS
    fi
  )
  printf 'PASS SHA256 checksums verified: %s/SHA256SUMS\n' "$artifacts"
}

case "$PHASE" in
  validate)
    validate_sources
    ;;
  assemble)
    validate_sources
    assemble_packages
    ;;
  zip)
    create_archives
    ;;
  checksums)
    write_checksums
    ;;
  all)
    validate_sources
    assemble_packages
    create_archives
    write_checksums
    ;;
  *)
    fail "Unknown phase '$PHASE'. Use validate, assemble, zip, checksums, or all."
    ;;
esac
