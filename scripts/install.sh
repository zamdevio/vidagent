#!/usr/bin/env bash
# vidagent installer — download a release binary, verify SHA256, install to PATH.
# Works on linux, macOS, and WSL. Requires: curl + a sha256 tool.
set -euo pipefail

# ── defaults ──
REPO="zamdevio/vidagent"
ARCH="$(uname -m)"
PLATFORM="$(uname -s | tr '[:upper:]' '[:lower:]')"
BIN_DIR="${VIDAGENT_BIN_DIR:-$HOME/.local/bin}"
VERSION="${VIDAGENT_VERSION:-}"

usage() {
  cat <<HELP
Usage: install.sh [options]

Options:
  --bin-dir DIR    Directory for the vidagent binary (default: ~/.local/bin)
  --version VER    Install a specific version (default: latest)
  --yes            Skip the confirmation prompt
  -h, --help       Show this help

Environment:
  VIDAGENT_BIN_DIR    Same as --bin-dir
  VIDAGENT_VERSION    Same as --version

Homepage: https://github.com/zamdevio/vidagent
HELP
  exit 0
}

# ── arg parsing ──
while [[ $# -gt 0 ]]; do
  case "$1" in
    --bin-dir) BIN_DIR="$2"; shift 2 ;;
    --bin-dir=*) BIN_DIR="${1#*=}"; shift ;;
    --version) VERSION="$2"; shift 2 ;;
    --version=*) VERSION="${1#*=}"; shift ;;
    --yes) shift ;;
    -h|--help) usage ;;
    *) echo "unknown option: $1"; exit 1 ;;
  esac
done

die() { echo "install.sh: $1" >&2; exit 1; }

[[ -n "${HOME:-}" ]] || die "HOME is not set. Set HOME or --bin-dir, then run this installer again."

# ── deps check ──
need_curl() {
  command -v curl >/dev/null 2>&1 || die "Missing 'curl'. Install it, then run this installer again."
}
need_curl

sha256_of() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | awk '{ print $1 }'
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | awk '{ print $1 }'
  elif command -v openssl >/dev/null 2>&1; then
    openssl dgst -sha256 "$1" | awk '{ print $NF }'
  else
    die "Missing a SHA-256 tool. Install sha256sum, shasum, or openssl, then run this installer again."
  fi
}

if ! command -v sha256sum >/dev/null 2>&1 && ! command -v shasum >/dev/null 2>&1 && ! command -v openssl >/dev/null 2>&1; then
  die "Missing a SHA-256 tool. Install sha256sum, shasum, or openssl, then run this installer again."
fi

# ── platform detect ──
case "$ARCH" in
  x86_64|amd64) ARCH="x64" ;;
  aarch64|arm64) ARCH="arm64" ;;
  *) die "Unsupported architecture: $ARCH. Install the npm package instead: npm install -g vidagent" ;;
esac

case "$PLATFORM" in
  linux) TARGET="linux-${ARCH}" ;;
  darwin) TARGET="darwin-${ARCH}" ;;
  msys*|mingw*|cygwin*) die "Use install.ps1 on Windows: irm https://raw.githubusercontent.com/${REPO}/main/scripts/install.ps1 | iex" ;;
  *) die "Unsupported platform: $PLATFORM. See https://github.com/${REPO}" ;;
esac

ARCHIVE="vidagent-${TARGET}.tar.gz"
# ── existing install check ──
if command -v vidagent >/dev/null 2>&1; then
  CURRENT="$(vidagent version 2>/dev/null || echo 'unknown')"
  echo "vidagent already installed: ${CURRENT}"
  if [[ -z "$VERSION" ]]; then
    echo "To upgrade, set --version or pull the latest tag. Re-running with --version to replace."
  fi
fi

# ── resolve version ──
if [[ -z "$VERSION" ]]; then
  echo "Fetching latest release..."
  VERSION="$(curl -fsSL "https://api.github.com/repos/${REPO}/releases/latest" | sed -n 's/.*"tag_name"[[:space:]]*:[[:space:]]*"v\([^"]*\)".*/\1/p' | head -n 1 || true)"
  [[ -n "$VERSION" ]] || die "Could not determine the latest version. Set --version to pin one."
fi
echo "Installing vidagent ${VERSION} (${TARGET})"

# ── download ──
DOWNLOAD_URL="https://github.com/${REPO}/releases/download/v${VERSION}/${ARCHIVE}"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

echo "Downloading ${ARCHIVE}..."
curl -fsSL --retry 3 -o "$TMP_DIR/$ARCHIVE" "$DOWNLOAD_URL" || die "Download failed: $DOWNLOAD_URL"

# ── verify ──
echo "Verifying SHA256..."
EXPECTED="$(curl -fsSL "https://github.com/${REPO}/releases/download/v${VERSION}/SHA256SUMS" | grep "$ARCHIVE" | awk '{ print $1 }' || true)"
if [[ -n "$EXPECTED" ]]; then
  ACTUAL="$(sha256_of "$TMP_DIR/$ARCHIVE")"
  [[ "$ACTUAL" == "$EXPECTED" ]] || die "SHA256 mismatch: expected ${EXPECTED}, got ${ACTUAL}"
  echo "SHA256 verified."
else
  echo "WARNING: no SHA256SUMS found for this release - skipping verification."
fi

# ── install ──
mkdir -p "$BIN_DIR"
tar -xzf "$TMP_DIR/$ARCHIVE" -C "$TMP_DIR"
cp "$TMP_DIR/vidagent-${TARGET}" "$BIN_DIR/vidagent"
chmod +x "$BIN_DIR/vidagent"

# ── PATH management ──
case ":$PATH:" in
  *":$BIN_DIR:"*) PATH_NEEDS_UPDATE=0 ;;
  *) PATH_NEEDS_UPDATE=1 ;;
esac
if [[ "$PATH_NEEDS_UPDATE" == "1" ]]; then
  case "$SHELL" in
    */zsh) PROFILE="$HOME/.zshrc" ;;
    */fish) echo "fish: add 'set -gx PATH $BIN_DIR \$PATH' to your config.fish" ;;
    *) PROFILE="$HOME/.bashrc" ;;
  esac
  if [[ -n "${PROFILE:-}" && -f "$PROFILE" ]]; then
    echo "export PATH=\"$BIN_DIR:\$PATH\"" >> "$PROFILE"
    echo "Added $BIN_DIR to PATH in $PROFILE"
    echo "Run: export PATH=\"$BIN_DIR:\$PATH\" (for this session)"
  fi
fi

echo ""
echo "vidagent ${VERSION} installed to ${BIN_DIR}/vidagent"
echo ""
echo "Next steps:"
echo "  vidagent install      # pick your lane, install the editing stack"
echo "  vidagent doctor       # verify everything"
echo ""
echo "Docs: https://github.com/${REPO}"
