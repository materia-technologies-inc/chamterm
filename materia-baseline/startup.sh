#!/usr/bin/env bash
#
# Copyright 2026 - 2027 Materia Technologies, Inc.
#
# SPDX-License-Identifier: MIT
#

# Makes a macOS or Linux machine and this checkout ready to work: installs the tools toolchain.jsonc pins, checks them,
# then runs the repository's own scripts/setup-repository.ts when there is one. Run it again whenever a pin or a
# lockfile moved; on a machine that is ready it installs nothing.
#
#   bash materia-baseline/startup.sh
#   bash materia-baseline/startup.sh --ci   for a CI runner: installs exactly the versions pinned here, whatever the
#                                           runner had, and leaves shell profiles and setup-repository.ts out
#
# It does not install .NET, because which directory .NET belongs in is the machine owner's choice. It names what is
# missing and prints the commands.

set -euo pipefail

FOR_CI=()
case "${1:-}" in
  '') ;;
  --ci) FOR_CI=(--ci) ;;
  *) echo "Unknown argument: $1 (there is only --ci)" >&2; exit 2 ;;
esac

case "$(uname -s)" in
  Linux) MACHINE_DOTNET=/usr/share/dotnet ;;
  Darwin) MACHINE_DOTNET=/usr/local/share/dotnet ;;
  *) echo "This script is for macOS and Linux. On Windows, run startup.ps1 in PowerShell." >&2; exit 1 ;;
esac

BASELINE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPOSITORY="$(dirname "$BASELINE")"
SCRIPTS="$BASELINE/scripts/bootstrap-environment"
cd "$REPOSITORY"

pin() {
  local value
  value="$(sed -n "s/^[[:space:]]*\"$1\"[[:space:]]*:[[:space:]]*\"\([^\"]*\)\".*/\1/p" "$BASELINE/toolchain.jsonc")"
  [ -n "$value" ] || { echo "toolchain.jsonc has no '$1' pin." >&2; exit 1; }
  echo "$value"
}

PROTO_VERSION="$(pin proto)"
PROTO_DIR="${PROTO_HOME:-$HOME/.proto}"
# Proto's shim runs this Bun whatever .prototools says; a new checkout has none.
PROTO_BUN_VERSION="$(pin bun)"
export PROTO_BUN_VERSION
# Proto's makers renamed themselves, and the address this Proto has for its plugins refuses downloads.
# bootstrap-environment.ts records the new one for the four tools; this covers what comes before, and Proto's own plugins.
export PROTO_BUILTIN_REGISTRY_NAMESPACE=titon
export PATH="$PROTO_DIR/shims:$PROTO_DIR/bin:$PATH"

# Proto's shims can print another line first.
bun_version() { "$PROTO_DIR/shims/bun" --version 2>/dev/null | grep -E '^[0-9]+[.][0-9]+[.][0-9]+' | head -n 1 || true; }
proto_version() { "$PROTO_DIR/bin/proto" --version 2>/dev/null | sed -n 's/^proto //p' || true; }

# Runs a download up to three times, waiting longer each time.
with_retries() {
  local pause
  for pause in 5 15; do
    "$@" && return
    echo "That failed; trying again in $pause seconds." >&2
    sleep "$pause"
  done
  "$@"
}

install_proto() {
  curl -fsSL https://moonrepo.dev/install/proto.sh | bash -s -- "$PROTO_VERSION" --yes
}

install_pinned_bun() {
  [ "$(bun_version)" = "$PROTO_BUN_VERSION" ] && return
  echo "=== Installing Bun $PROTO_BUN_VERSION ==="
  with_retries "$PROTO_DIR/bin/proto" install bun "$PROTO_BUN_VERSION"
  [ "$(bun_version)" = "$PROTO_BUN_VERSION" ] || { echo "Bun $PROTO_BUN_VERSION is not there after installing it." >&2; exit 1; }
}

# --- .NET ---------------------------------------------------------------------------------------------------------

SDKS="$(pin dotnet | tr ',' ' ')"

missing_sdks() {
  local sdk
  for sdk in $SDKS; do [ -d "$1/sdk/$sdk" ] || printf '%s ' "$sdk"; done
}

# SDK versions, one a line, oldest first. A preview comes before its release: -zz sorts after -preview and -rc.
sort_sdks() { sed -e '/^$/d' -e '/-/!s/$/-zz/' | sort -V | sed 's/-zz$//'; }

# Whether directory $1 has an SDK newer than $2, whose dotnet program must then stay.
has_newer_sdk() {
  local newest
  newest="$({ ls "$1/sdk" 2>/dev/null | grep '^[0-9]'; echo "$2"; } | sort_sdks | tail -n 1)"
  [ "$newest" != "$2" ]
}

# The directory of the dotnet that PATH finds, with links followed.
dotnet_on_path() {
  local path target
  path="$(command -v dotnet)" || return 0
  while [ -L "$path" ]; do
    target="$(readlink "$path")"
    case "$target" in /*) path="$target" ;; *) path="$(dirname "$path")/$target" ;; esac
  done
  (cd "$(dirname "$path")" && pwd)
}

require_dotnet() {
  local root target as_root sdk keep
  while IFS= read -r root; do
    if [ -n "$root" ] && [ -x "$root/dotnet" ] && [ -z "$(missing_sdks "$root")" ]; then
      export DOTNET_ROOT="$root"
      export PATH="$root:$PATH"
      break
    fi
    root=""
  done < <(printf '%s\n' "${DOTNET_ROOT:-}" "$(dotnet_on_path)" "$HOME/.dotnet" "$MACHINE_DOTNET")

  if [ -z "$root" ]; then
    {
      # Beside the SDKs that are here already, because a terminal uses one directory.
      target="$HOME/.dotnet"
      for root in "$MACHINE_DOTNET" "$HOME/.dotnet" "${DOTNET_ROOT:-}"; do
        if [ -n "$root" ] && [ -x "$root/dotnet" ] && [ -d "$root/sdk" ]; then target="$root"; fi
      done
      as_root=""
      if [ -d "$target" ] && [ ! -w "$target" ]; then as_root="sudo "; fi
      echo "No directory has all the .NET SDKs this needs: $SDKS"
      echo "Install the missing ones, then run this again:"
      echo
      echo "  curl -fsSL https://dot.net/v1/dotnet-install.sh -o /tmp/dotnet-install.sh"
      # Oldest first, so that the newest SDK's dotnet program is the one that stays.
      for sdk in $(missing_sdks "$target" | tr ' ' '\n' | sort_sdks); do
        keep=""
        if has_newer_sdk "$target" "$sdk"; then keep=" --skip-non-versioned-files"; fi
        echo "  ${as_root}bash /tmp/dotnet-install.sh --version $sdk --install-dir \"$target\"$keep"
      done
      echo "  ${as_root}\"$target/dotnet\" workload install wasm-tools --skip-sign-check --skip-manifest-update"
      if [ ! -d "$target" ]; then
        echo
        echo "To share them between accounts, run the same as root with $MACHINE_DOTNET instead."
      fi
    } >&2
    exit 1
  fi
  echo ".NET: $root has $SDKS"

  if ! "$root/dotnet" workload list 2>/dev/null | grep -Eq '^[[:space:]]*wasm-tools'; then
    echo "The wasm-tools workload is missing. Install it, then run this again, as root if $root needs it:" >&2
    echo "  \"$root/dotnet\" workload install wasm-tools --skip-sign-check --skip-manifest-update" >&2
    exit 1
  fi
}

# --- The machine --------------------------------------------------------------------------------------------------

# A machine set up with a newer baseline than this copy is left alone, but for the .NET SDKs this copy pins: they
# install side by side, and a repository builds only with its own.
SCOPE=full
if [ ${#FOR_CI[@]} -eq 0 ] && [ -f "$HOME/.materia/baseline-release" ] && [ -x "$PROTO_DIR/bin/proto" ]; then
  install_pinned_bun
  SCOPE="$("$PROTO_DIR/shims/bun" run --no-install "$SCRIPTS/machine-release.ts" | tail -n 1)"
fi

if [ "$SCOPE" = repository-only ]; then
  echo "This machine was set up with a newer baseline than this repository has, so its shared tools are left alone."
  echo "To move this repository to the newest baseline: bun materia-baseline/scripts/baseline.ts update"
fi
require_dotnet

if [ "$SCOPE" = full ]; then
  if [ "$(proto_version)" != "$PROTO_VERSION" ]; then
    echo "=== Installing Proto $PROTO_VERSION ==="
    with_retries install_proto
    [ "$(proto_version)" = "$PROTO_VERSION" ] || { echo "Proto $PROTO_VERSION is not there after installing it." >&2; exit 1; }
  fi
  install_pinned_bun
fi

"$PROTO_DIR/shims/bun" run --no-install "$SCRIPTS/bootstrap-environment.ts" ${FOR_CI[@]+"${FOR_CI[@]}"}
"$PROTO_DIR/shims/bun" run --no-install "$SCRIPTS/verify-environment.ts" ${FOR_CI[@]+"${FOR_CI[@]}"}

if [ "$SCOPE" = full ]; then
  echo
  echo "=== Looking for superseded .NET SDKs and browsers ==="
  # It never stops the setup: a runner that repeats this at every start would never start again.
  "$PROTO_DIR/shims/bun" run --no-install "$SCRIPTS/prune-superseded-toolchains.ts" < /dev/null ||
    echo "That did not finish; the setup goes on without it." >&2
fi

if [ ${#FOR_CI[@]} -gt 0 ]; then
  echo "The tools this repository pins are installed."
  exit 0
fi

# --- Shell profiles -----------------------------------------------------------------------------------------------

add_to_profile() {
  local profile="$1" marker="$2" block="$3"
  if [ -f "$profile" ] && grep -qF "$marker" "$profile"; then return; fi
  printf '\n%s\n%s\n' "$marker" "$block" >> "$profile"
  echo "Added '$marker' to $profile"
}

# No block names a version, so each survives a moved pin.
set_up_profile() {
  add_to_profile "$1" '# .NET (materia-baseline)' "export DOTNET_ROOT=\"$DOTNET_ROOT\"
export DOTNET_ROLL_FORWARD=LatestMajor
export PATH=\"\$DOTNET_ROOT:\$HOME/.dotnet/tools:\$PATH\""
  # shellcheck disable=SC2016  # Expanded by the profile, not here.
  add_to_profile "$1" '# Pinned tools (materia-baseline)' '[ -f "$HOME/.cargo/env" ] && . "$HOME/.cargo/env"
for materia_bin in $(find "$HOME/.materia/tools" -mindepth 3 -maxdepth 3 -type d -name bin 2>/dev/null); do
  export PATH="$materia_bin:$PATH"
done
unset materia_bin
export PROTO_HOME="${PROTO_HOME:-$HOME/.proto}"
export PATH="$PROTO_HOME/shims:$PROTO_HOME/bin:$PATH"'
}

if [ "$SCOPE" = full ]; then
  set_up_profile "$HOME/.bashrc"
  if [ "$(uname -s)" = Darwin ] || [ -f "$HOME/.zshrc" ] || command -v zsh >/dev/null 2>&1; then set_up_profile "$HOME/.zshrc"; fi
fi

# --- The repository ----------------------------------------------------------------------------------------------

if [ -f scripts/setup-repository.ts ]; then
  echo
  echo "=== Setting up this repository ==="
  # The managed tools, for this process; a new terminal has them already.
  for bin in "$HOME/.materia/tools"/*/*/bin; do [ -d "$bin" ] && PATH="$bin:$PATH"; done
  export PATH="$PROTO_DIR/shims:$HOME/.cargo/bin:$PATH"
  "$PROTO_DIR/shims/bun" run --no-install scripts/setup-repository.ts
fi

echo
echo "Ready. Open a new terminal, so that it finds the tools."
