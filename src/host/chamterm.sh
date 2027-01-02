#!/bin/sh
#
# Copyright 2026 - 2027 Materia Technologies, Inc.
#
# SPDX-License-Identifier: MIT
#

# The `chamterm` command on macOS and Linux, in the app's resources as bin/chamterm. A link to it works too.
self=$0
while [ -L "$self" ]; do
  link=$(readlink "$self")
  case $link in
    /*) self=$link ;;
    *) self=$(dirname "$self")/$link ;;
  esac
done
resources=$(cd "$(dirname "$self")/.." && pwd)
case $(uname) in
  Darwin) app=$resources/../MacOS/ChamTerm ;;
  *) app=$resources/../chamterm ;;
esac
ELECTRON_RUN_AS_NODE=1 exec "$app" "$resources/app.asar/dist/host/cli.js" "$@"
