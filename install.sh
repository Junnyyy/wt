#!/usr/bin/env bash
set -euo pipefail

REPO="Junnyyy/wt"
BIN_DIR="$HOME/.local/bin"
BIN_PATH="$BIN_DIR/wt"

# Guard: refuse to overwrite a non-symlink (matches existing install script convention)
if [ -e "$BIN_PATH" ] && [ ! -L "$BIN_PATH" ]; then
  echo "Error: $BIN_PATH exists and is not a symlink."
  echo "Another tool may own this path. Inspect with: ls -la $BIN_PATH"
  echo "Remove manually if safe: rm $BIN_PATH"
  exit 1
fi

# Detect OS
OS="$(uname -s)"
if [ "$OS" != "Darwin" ]; then
  echo "Error: Only macOS is supported right now (detected: $OS)"
  exit 1
fi

# Detect architecture
ARCH="$(uname -m)"
case "$ARCH" in
  arm64|aarch64) ARCH="arm64" ;;
  x86_64)        ARCH="x64" ;;
  *)
    echo "Error: Unsupported architecture: $ARCH"
    exit 1
    ;;
esac

BINARY="wt-darwin-${ARCH}"

# Fetch latest release tag
echo "Fetching latest release..."
TAG=$(curl -fsSL "https://api.github.com/repos/${REPO}/releases/latest" | grep '"tag_name"' | sed -E 's/.*"tag_name": *"([^"]+)".*/\1/')

if [ -z "$TAG" ]; then
  echo "Error: Could not determine latest release tag"
  exit 1
fi

URL="https://github.com/${REPO}/releases/download/${TAG}/${BINARY}"

echo "Downloading ${BINARY} (${TAG})..."
mkdir -p "$BIN_DIR"
curl -fsSL "$URL" -o "$BIN_PATH"
chmod +x "$BIN_PATH"

echo "Installed wt ${TAG} to ${BIN_PATH}"

# PATH hint
case ":$PATH:" in
  *":$BIN_DIR:"*) ;;
  *)
    echo ""
    echo "Add ~/.local/bin to your PATH:"
    echo "  export PATH=\"\$HOME/.local/bin:\$PATH\""
    ;;
esac

echo ""
echo "Set up shell integration (recommended):"
echo "  wt shell-init >> ~/.zshrc && source ~/.zshrc"
