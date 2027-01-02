#
# Copyright 2026 - 2027 Materia Technologies, Inc.
#
# SPDX-License-Identifier: MIT
#

# Makes a Windows machine and this checkout ready to work: installs the tools toolchain.jsonc pins, checks them, then
# runs the repository's own scripts/setup-repository.ts when there is one. Run it again whenever a pin or a lockfile
# moved; on a machine that is ready it installs nothing.
#
#   .\materia-baseline\startup.ps1               asks for administrator rights only when a machine-wide step is needed
#   .\materia-baseline\startup.ps1 -NoElevate    never asks: stops and names what is needed. For a coding agent
#
# ASCII only: Windows PowerShell 5.1, all a new machine has, misreads anything else in a file without a BOM.

[CmdletBinding()]
param([switch]$NoElevate)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

if ($env:OS -ne 'Windows_NT') { throw 'This script is for Windows. On macOS and Linux, run startup.sh.' }

$repository = Split-Path -Parent $PSScriptRoot
$scripts = Join-Path $PSScriptRoot 'scripts\bootstrap-environment'
. (Join-Path $scripts 'machine-wide.ps1')
Set-Location $repository

$toolchain = Get-Content -Raw (Join-Path $PSScriptRoot 'toolchain.jsonc')
function Get-Pin([string]$Name) {
    if ($toolchain -notmatch "(?m)^\s*`"$Name`"\s*:\s*`"([^`"]+)`"") { throw "toolchain.jsonc has no '$Name' pin." }
    return $Matches[1]
}

# The version a program reports, or $null when it is not there. Proto's shims can print another line first.
function Get-InstalledVersion([string]$Program) {
    $ErrorActionPreference = 'Continue'
    if (-not (Test-Path $Program)) { return $null }
    $line = @(& $Program --version 2>$null) -match '^(proto )?\d+\.\d+\.\d+' | Select-Object -First 1
    if ($line) { return $line -replace '^proto ', '' }
    return $null
}

function Invoke-Checked([string]$What, [scriptblock]$Action) {
    # Windows PowerShell 5.1 otherwise stops at a program's first line on stderr when output is redirected.
    $ErrorActionPreference = 'Continue'
    Write-Host ''
    Write-Host "=== $What ===" -ForegroundColor Cyan
    & $Action
    if ($LASTEXITCODE -ne 0) { throw "$What failed (exit code $LASTEXITCODE)." }
}

# Runs a download up to three times, waiting longer each time. When all fail, it throws the first error: a later one can
# be about what the first try left behind.
function Invoke-WithRetries([scriptblock]$Download) {
    $first = $null
    foreach ($pause in 5, 15, 0) {
        try { & $Download; return }
        catch {
            if (-not $first) { $first = $_ }
            if ($pause -eq 0) { Write-Host "$_" -ForegroundColor Yellow; throw $first }
            Write-Host "$_ Trying again in $pause seconds." -ForegroundColor Yellow
        }
        Start-Sleep -Seconds $pause
    }
}

function Install-PinnedBun {
    if ((Get-InstalledVersion "$shims\bun.exe") -eq $env:PROTO_BUN_VERSION) { return }
    Invoke-WithRetries { Invoke-Checked "Installing Bun $env:PROTO_BUN_VERSION" { & "$protoBin\proto.exe" install bun $env:PROTO_BUN_VERSION } }
    if ((Get-InstalledVersion "$shims\bun.exe") -ne $env:PROTO_BUN_VERSION) { throw "Bun $env:PROTO_BUN_VERSION is not there after installing it." }
}

$proto = Get-Pin 'proto'
$sdks = @((Get-Pin 'dotnet') -split ',' | ForEach-Object { $_.Trim() })
$protoHome = if ($env:PROTO_HOME) { $env:PROTO_HOME } else { "$env:USERPROFILE\.proto" }
$shims = "$protoHome\shims"
$protoBin = "$protoHome\bin"
$tools = "$env:USERPROFILE\.materia\tools"
# Keep this order, "GitHub CLI" (an unpinned install) included: other setup scripts on Materia's machines use it too. With
# another order the two would rewrite PATH after each other, and ask for administrator rights each time.
$pathEntries = @("$tools\gh\$(Get-Pin 'gh')\bin", "$env:ProgramFiles\GitHub CLI", "$tools\mingw\$(Get-Pin 'mingw')\mingw64\bin",
    "$tools\jq\$(Get-Pin 'jq')\bin", $shims, $protoBin)

# Proto's shim runs this Bun whatever .prototools says; a new checkout has none.
$env:PROTO_BUN_VERSION = Get-Pin 'bun'
# Proto's makers renamed themselves, and the address this Proto has for its plugins refuses downloads.
# bootstrap-environment.ts records the new one for the four tools; this covers what comes before, and Proto's own plugins.
$env:PROTO_BUILTIN_REGISTRY_NAMESPACE = 'titon'
$env:PATH = "$shims;$protoBin;$env:PATH"

# A machine set up with a newer baseline than this copy is left alone, but for the .NET SDKs this copy pins: they
# install side by side, and a repository builds only with its own.
$scope = 'full'
if ((Test-Path "$env:USERPROFILE\.materia\baseline-release") -and (Test-Path "$protoBin\proto.exe")) {
    Install-PinnedBun
    $scope = @(& "$shims\bun.exe" run --no-install (Join-Path $scripts 'machine-release.ts')) | Select-Object -Last 1
    if ($LASTEXITCODE -ne 0) { throw 'Could not compare this copy of the baseline with the one the machine was set up with.' }
}

$older = $scope -eq 'repository-only'
if ($older) {
    Write-Host 'This machine was set up with a newer baseline than this repository has, so its shared tools are left alone.' -ForegroundColor Yellow
    Write-Host 'To move this repository to the newest baseline: bun materia-baseline/scripts/baseline.ts update'
}

$work = @(Get-MachineWideWork $sdks $pathEntries -DotnetOnly:$older)
if ($work.Count -gt 0) {
    Write-Host 'This machine needs these steps, which take administrator rights:'
    $work | ForEach-Object { Write-Host "  - $_" }

    $principal = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
    if ($principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        Install-MachineWide $sdks $pathEntries -DotnetOnly:$older
    }
    elseif ($NoElevate) {
        Write-Host 'Run .\materia-baseline\startup.ps1 without -NoElevate, and approve the prompt.'
        exit 1
    }
    else {
        # A literal for each value, because the elevated process gets one command line. It works in this directory too,
        # whose global.json decides which SDK the workload belongs to.
        $literal = { param($values) '@(' + ((@($values) | ForEach-Object { "'" + [Management.Automation.Language.CodeGeneration]::EscapeSingleQuotedStringContent($_) + "'" }) -join ',') + ')' }
        $command = "try { . $(& $literal (Join-Path $scripts 'machine-wide.ps1'))[0]; Set-Location -LiteralPath ($(& $literal $repository)[0]); Install-MachineWide $(& $literal $sdks) $(& $literal $pathEntries) -DotnetOnly:`$$older; exit 0 } " +
            "catch { Write-Host (`$_ | Out-String) -ForegroundColor Red; [void](Read-Host 'Press Enter to close this window'); exit 1 }"
        $encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($command))
        $process = Start-Process -FilePath (Get-Process -Id $PID).Path -Verb RunAs -Wait -PassThru `
            -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', $encoded)
        if ($process.ExitCode -ne 0) { throw 'The machine-wide steps failed.' }
    }
}

$env:DOTNET_ROOT = Find-DotnetRoot $sdks
if (-not $env:DOTNET_ROOT) { throw "No .NET root has all of $($sdks -join ', ')." }
$env:PATH = "$env:DOTNET_ROOT;$env:PATH"

if (-not $older) {
    if ((Get-InstalledVersion "$protoBin\proto.exe") -ne $proto) {
        Write-Host ''
        Write-Host "=== Installing Proto $proto ===" -ForegroundColor Cyan
        # Without the version as an argument, this script installs the latest.
        Invoke-WithRetries { Invoke-Expression "& { $(Invoke-RestMethod https://moonrepo.dev/install/proto.ps1) } $proto" }
        if ((Get-InstalledVersion "$protoBin\proto.exe") -ne $proto) { throw "Proto $proto is not there after installing it. Close programs that use it, and run this again." }
    }
    Install-PinnedBun

    $userPath = Get-StoredPath $UserEnvironmentKey
    $orderedUserPath = Get-OrderedPath $userPath $pathEntries
    if ($orderedUserPath -ne $userPath) { Set-StoredPath $UserEnvironmentKey $orderedUserPath }
}

Invoke-Checked 'Installing the other tools' { & "$shims\bun.exe" run --no-install (Join-Path $scripts 'bootstrap-environment.ts') }
Invoke-Checked 'Checking the tools' { & "$shims\bun.exe" run --no-install (Join-Path $scripts 'verify-environment.ts') }

$setup = Join-Path $repository 'scripts\setup-repository.ts'
if (Test-Path $setup) {
    # The managed tools, for this process; a new terminal has them already.
    $env:PATH = ($pathEntries -join ';') + ";$env:USERPROFILE\.cargo\bin;$env:PATH"
    Invoke-Checked 'Setting up this repository' { & "$shims\bun.exe" run --no-install $setup }
}

Write-Host ''
Write-Host 'Ready. Open a new terminal, so that it finds the tools.' -ForegroundColor Green
