#
# Copyright 2026 - 2027 Materia Technologies, Inc.
#
# SPDX-License-Identifier: MIT
#

# Sets up this machine and checkout: runs materia-baseline\startup.ps1 with the same arguments.
& (Join-Path $PSScriptRoot 'materia-baseline\startup.ps1') @args
exit $LASTEXITCODE
