#
# Copyright 2026 - 2027 Materia Technologies, Inc.
#
# SPDX-License-Identifier: MIT
#

# The Windows setup that needs administrator rights: the .NET SDKs and their workload, long paths, and the order of the
# machine PATH. startup.ps1 dot-sources this file to ask what is missing, and runs Install-MachineWide elevated only
# when something is.
#
# ASCII only: Windows PowerShell 5.1, all a new machine has, misreads anything else in a file without a BOM.

$FileSystemKey = 'HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem'
$MachineEnvironmentKey = 'HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\Environment'
$UserEnvironmentKey = 'HKCU:\Environment'

# PATH as it is stored, with %SystemRoot% and the like unexpanded, so that writing it back loses nothing.
function Get-StoredPath([string]$Key) {
    return [string](Get-Item $Key).GetValue('Path', '', 'DoNotExpandEnvironmentNames')
}

function Set-StoredPath([string]$Key, [string]$Value) {
    Set-ItemProperty -Path $Key -Name Path -Value $Value -Type ExpandString
    # Setting any variable through .NET tells running programs that the environment changed.
    [Environment]::SetEnvironmentVariable('MATERIA_BASELINE_REFRESH', '1', 'User')
    [Environment]::SetEnvironmentVariable('MATERIA_BASELINE_REFRESH', $null, 'User')
}

# The PATH with $Entries first, duplicates dropped, and earlier versions of the managed tools dropped.
function Get-OrderedPath([string]$Current, [string[]]$Entries) {
    $seen = @{}
    $ordered = foreach ($entry in @($Entries) + @($Current -split ';')) {
        $name = $entry.Trim().TrimEnd('\').ToLowerInvariant()
        if (-not $name -or $seen.ContainsKey($name)) { continue }
        if ($name -like '*\.materia\tools\*' -and $Entries -notcontains $entry.Trim()) { continue }
        $seen[$name] = $true
        $entry.Trim()
    }
    return @($ordered) -join ';'
}

# The .NET root that has every SDK, or $null.
function Find-DotnetRoot([string[]]$Sdks) {
    foreach ($root in @("$env:USERPROFILE\.dotnet", "$env:ProgramFiles\dotnet", "$env:LOCALAPPDATA\Microsoft\dotnet")) {
        if (-not (Test-Path "$root\dotnet.exe")) { continue }
        if (-not ($Sdks | Where-Object { -not (Test-Path "$root\sdk\$_") })) { return $root }
    }
    return $null
}

# A key that sorts SDK versions as text, oldest first: numbers padded, and a preview before its release, because -zz
# sorts after -preview and -rc.
function Get-SdkSortKey([string]$Version) {
    if ($Version -notlike '*-*') { $Version += '-zz' }
    return [regex]::Replace($Version, '\d+', { param($number) $number.Value.PadLeft(10, '0') })
}

# Whether the .NET root has an SDK newer than $Sdk, whose dotnet program must then stay.
function Test-NewerSdk([string]$Root, [string]$Sdk) {
    $newer = @(Get-ChildItem "$Root\sdk" -ErrorAction SilentlyContinue | Where-Object {
        $_.Name -match '^\d' -and [string]::CompareOrdinal((Get-SdkSortKey $_.Name), (Get-SdkSortKey $Sdk)) -gt 0 })
    return $newer.Count -gt 0
}

function Test-WasmTools([string]$Root) {
    $ErrorActionPreference = 'Continue'
    # The list includes what Visual Studio installed, and keeps it after the files are gone, so the files are checked too.
    if (-not (Test-Path "$Root\packs\Microsoft.NET.Runtime.WebAssembly.Sdk")) { return $false }
    return [bool](@(& "$Root\dotnet.exe" workload list 2>$null) -match '^\s*wasm-tools\b')
}

function Test-LongPaths {
    $property = Get-ItemProperty -Path $FileSystemKey -Name LongPathsEnabled -ErrorAction SilentlyContinue
    return ($null -ne $property) -and ($property.LongPathsEnabled -eq 1)
}

# What Install-MachineWide would do, one line each; nothing when the machine is ready. -DotnetOnly is for a copy older
# than the baseline the machine was set up with: it adds its .NET SDKs and leaves the rest.
function Get-MachineWideWork([string[]]$Sdks, [string[]]$PathEntries, [switch]$DotnetOnly) {
    $root = Find-DotnetRoot $Sdks
    if (-not $root) { "install the .NET SDKs $($Sdks -join ', ')" }
    if (-not $root -or -not (Test-WasmTools $root)) { 'install the .NET wasm-tools workload' }
    if ($DotnetOnly) { return }
    if (-not (Test-LongPaths)) { 'enable Windows long paths' }
    $path = Get-StoredPath $MachineEnvironmentKey
    if ((Get-OrderedPath $path $PathEntries) -ne $path) { 'put the pinned tools first on the machine PATH' }
}

function Install-MachineWide([string[]]$Sdks, [string[]]$PathEntries, [switch]$DotnetOnly) {
    $ErrorActionPreference = 'Stop'
    $ProgressPreference = 'SilentlyContinue'

    $root = Find-DotnetRoot $Sdks
    if (-not $root) {
        $root = "$env:ProgramFiles\dotnet"
        $temporary = Join-Path ([IO.Path]::GetTempPath()) "materia-dotnet-$([Guid]::NewGuid())"
        New-Item -ItemType Directory $temporary | Out-Null
        try {
            $installer = Join-Path $temporary 'dotnet-install.ps1'
            Invoke-WebRequest -UseBasicParsing -Uri 'https://dot.net/v1/dotnet-install.ps1' -OutFile $installer
            foreach ($sdk in $Sdks) {
                if (Test-Path "$root\sdk\$sdk") { continue }
                Write-Host "Installing the .NET SDK $sdk into $root"
                # An older dotnet program could not run the newer SDK.
                & $installer -Version $sdk -InstallDir $root -NoPath -SkipNonVersionedFiles:(Test-NewerSdk $root $sdk)
            }
        }
        finally {
            Remove-Item $temporary -Recurse -Force -ErrorAction SilentlyContinue
        }
        if ((Find-DotnetRoot $Sdks) -ne $root) { throw "The .NET SDKs $($Sdks -join ', ') are not all in $root after installing them." }
    }

    if (-not (Test-WasmTools $root)) {
        Write-Host 'Installing the .NET wasm-tools workload'
        & "$root\dotnet.exe" workload install wasm-tools --skip-sign-check --skip-manifest-update
        if ($LASTEXITCODE -ne 0 -or -not (Test-WasmTools $root)) { throw 'The .NET wasm-tools workload did not install.' }
    }
    if ($DotnetOnly) { return }

    if (-not (Test-LongPaths)) {
        # Bun and pnpm meet paths longer than 260 characters. Programs started from now on honor this.
        Write-Host 'Enabling Windows long paths'
        Set-ItemProperty -Path $FileSystemKey -Name LongPathsEnabled -Value 1 -Type DWord
    }

    # The machine PATH comes before the user's, so Git's old gh.exe or a system Node would otherwise win.
    $path = Get-StoredPath $MachineEnvironmentKey
    $ordered = Get-OrderedPath $path $PathEntries
    if ($ordered -ne $path) {
        Write-Host 'Putting the pinned tools first on the machine PATH'
        Set-StoredPath $MachineEnvironmentKey $ordered
    }
}
