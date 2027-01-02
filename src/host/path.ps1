#
# Copyright 2026 - 2027 Materia Technologies, Inc.
#
# SPDX-License-Identifier: MIT
#

# Puts ChamTerm's directory on the user's PATH on Windows, or takes it off; the installer runs it (build/installer.nsh).
# NSIS cannot do it itself: it cuts a long PATH off. Every other entry stays as it is, %variables% included.
param(
  [Parameter(Mandatory)][string]$Directory,
  [switch]$Remove,
  # For the test.
  [string]$Key = 'Environment'
)
$ErrorActionPreference = 'Stop'
$environment = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey($Key)
$old = [string]$environment.GetValue('Path', '', 'DoNotExpandEnvironmentNames')
$kind = if ($environment.GetValueNames() -contains 'Path') { $environment.GetValueKind('Path') } else { 'ExpandString' }
$entries = @($old -split ';')
$others = @($entries | Where-Object { $_.TrimEnd('\') -ne $Directory.TrimEnd('\') })
if ($Remove) {
  if ($others.Count -ne $entries.Count) { $environment.SetValue('Path', ($others -join ';'), $kind) }
} elseif ($others.Count -eq $entries.Count) {
  $environment.SetValue('Path', "$($old.TrimEnd(';'));$Directory".TrimStart(';'), $kind)
}
