#!/usr/bin/env bash
#
# Copyright 2026 - 2027 Materia Technologies, Inc.
#
# SPDX-License-Identifier: MIT
#

# Sets up this machine and checkout: runs materia-baseline/startup.sh with the same arguments.
exec bash "$(dirname "${BASH_SOURCE[0]}")/materia-baseline/startup.sh" "$@"
