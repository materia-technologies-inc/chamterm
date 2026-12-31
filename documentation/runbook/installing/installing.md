---
kind: runbook
scope: cross-cutting
status: active
confidence: high
version: '1.0'
created: 2026-12-30
updated: 2026-12-31
last-reviewed: 2026-12-30
owners:
  - Mark Stega
open-questions: []
related:
  - documentation/runbook/building/building.md
tags:
  - install
---

# Installing ChamTerm

While ChamTerm is in preview, nothing is published: build it from a copy of the repository.

## From a copy of the repository

Set the copy up as [`building.md`](../building/building.md) says, its Chameleon license token included. Then run this in the copy, and again
after each `git pull`:

```sh
pnpm install
pnpm run package
```

The file to install is then in `release/`; go on with your system's section below. The warnings described there are for a
file that was downloaded, so they may not appear. Close every ChamTerm window before you install a new build.

## From a release

Once there are releases, they are on the repository's
[Releases](https://github.com/materia-technologies-inc/chamterm/releases) page. They are not signed yet, so Windows and macOS warn
about them the first time. Go on only with a file from that page.

| System | File |
| :----- | :--- |
| Windows, x64 | `ChamTerm-Setup-<version>.exe` |
| macOS, Apple silicon | `ChamTerm-<version>-arm64.dmg` |
| Debian and Ubuntu, x64 | the `.deb` |
| Other Linux systems, x64 | the `.AppImage` |

## Windows

1. Start the installer. If "Windows protected your PC" appears, select **More info**, then **Run anyway**.
2. ChamTerm installs for you alone, without administrator rights, and starts.
3. Open a new shell. `chamterm .` starts ChamTerm in the shell's directory.

To remove it, use **Settings > Apps > Installed apps**. That takes `chamterm` off your PATH too.

## macOS

1. Open the disk image and drag ChamTerm to **Applications**.
2. Open ChamTerm. macOS says that it could not verify the app: select **Done**.
3. Open **System Settings > Privacy & Security**, scroll down to the message about ChamTerm, select **Open Anyway**, and
   confirm.
4. Put `chamterm` on your PATH, once:

   ```sh
   sudo mkdir -p /usr/local/bin
   sudo ln -sf /Applications/ChamTerm.app/Contents/Resources/bin/chamterm /usr/local/bin/chamterm
   ```

To remove it, drag ChamTerm to the Trash and delete `/usr/local/bin/chamterm`.

## Linux

- **The `.deb`:** `sudo apt install ./<file>.deb`. It puts `chamterm` on PATH. `sudo apt remove chamterm` removes it.
- **The AppImage:** make it executable with `chmod +x <file>.AppImage` and start it. To have `chamterm` on PATH, move it to
  a directory that is on it, under the name `chamterm`. Started from a shell, it keeps the shell until its window closes.

## Your settings

Options, and the layouts that come back, stay when ChamTerm is updated or removed. `configuration.md` says where the config
file is.

## Change Log

| Date       | Version | Author              | Change  |
| :--------- | :------ | :------------------ | :------ |
| 2026-12-31 | 1.0     | Mark Stega & Claude | **Moved to `documentation/`** (Mark), the layout that the Materia repositories share, with a header and this change log. Earlier changes are in Git history |
