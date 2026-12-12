#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND_DIR="$ROOT_DIR/go-backend"
PHASE="${1:-all}"
STAGING_DIR="${2:-}"

fail() {
  printf 'FAIL %s\n' "$*" >&2
  exit 1
}

check_go() {
  command -v go >/dev/null 2>&1 || fail "Go is not installed or is not on PATH."
  [[ -f "$BACKEND_DIR/go.mod" ]] || fail "Go module not found: $BACKEND_DIR/go.mod"
  local version
  version="$(go env GOVERSION)"
  [[ "$version" =~ ^go([0-9]+)\.([0-9]+) ]] || fail "Could not parse Go version: $version"
  local major="${BASH_REMATCH[1]}"
  local minor="${BASH_REMATCH[2]}"
  if (( major < 1 || (major == 1 && minor < 23) )); then
    fail "Go 1.23 or newer is required; found $version."
  fi
  printf 'Go toolchain: %s (%s)\n' "$version" "$(go version)"

  local cgo_packages
  cgo_packages="$(cd "$BACKEND_DIR" && go list -f '{{if .CgoFiles}}{{.ImportPath}} {{.CgoFiles}}{{end}}' ./... | sed '/^$/d')"
  if [[ -n "$cgo_packages" ]]; then
    printf 'CGO source detected:\n%s\n' "$cgo_packages" >&2
    fail "Cross-compilation needs target C toolchains; CGO will not be disabled automatically."
  fi
  printf 'CGO: no packages use CGO; native Go cross-compilation is supported.\n'
}

check_format() {
  local formatted
  if ! formatted="$(find "$BACKEND_DIR" -type f -name '*.go' -print0 | xargs -0 gofmt -l 2>&1)"; then
    printf '%s\n' "$formatted" >&2
    fail "gofmt could not parse Go source; source files were not modified."
  fi
  if [[ -n "$formatted" ]]; then
    printf 'Files requiring gofmt:\n%s\n' "$formatted" >&2
    fail "Go formatting validation failed; source files were not modified."
  fi
  printf 'PASS Go formatting: all Go source is gofmt-clean.\n'
}

run_tests() {
  printf 'Running go test ./...\n'
  (cd "$BACKEND_DIR" && go test ./...)
  printf 'PASS Go tests.\n'
}

build_targets() {
  [[ -n "$STAGING_DIR" ]] || fail "Pass a staging directory as the second argument."
  [[ ! -e "$STAGING_DIR/backend" ]] || fail "Refusing to overwrite existing backend staging output: $STAGING_DIR/backend"
  local output="$STAGING_DIR/backend"
  mkdir -p "$output/percy-linux" "$output/percy-mac" "$output/percy-windows"

  (
    cd "$BACKEND_DIR"
    GOOS=linux GOARCH=amd64 go build -o "$output/percy-linux/server" ./cmd/server
    GOOS=darwin GOARCH=amd64 go build -o "$output/percy-mac/server" ./cmd/server
    GOOS=darwin GOARCH=arm64 go build -o "$output/percy-mac/server-arm64" ./cmd/server
    GOOS=windows GOARCH=amd64 go build -o "$output/percy-windows/server.exe" ./cmd/server
  )

  local binary
  for binary in \
    "$output/percy-linux/server" \
    "$output/percy-mac/server" \
    "$output/percy-mac/server-arm64" \
    "$output/percy-windows/server.exe"; do
    [[ -s "$binary" ]] || fail "Cross-compiled binary is missing or empty: $binary"
  done
  printf 'PASS Cross-compilation: Linux amd64, macOS amd64/arm64, Windows amd64.\n'
}

case "$PHASE" in
  version)
    check_go
    ;;
  format)
    check_go
    check_format
    ;;
  test)
    command -v go >/dev/null 2>&1 || fail "Go is not installed or is not on PATH."
    (cd "$BACKEND_DIR" && go test ./...)
    printf 'PASS Go tests.\n'
    ;;
  build)
    check_go
    build_targets
    ;;
  all)
    check_go
    check_format
    run_tests
    build_targets
    ;;
  *)
    fail "Unknown phase '$PHASE'. Use version, format, test, build, or all."
    ;;
esac
