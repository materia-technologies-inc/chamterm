# materia-baseline, copied

This directory is an exact copy of one release of
[materia-baseline](https://github.com/materia-technologies-inc/materia-baseline); `manifest.json` says which.
**Do not edit it.** A check fails when a file differs, and an update refuses to run. Make a fix there, and an addition
in this repository's own files.

| Path | What it is |
| :--- | :--------- |
| `guide/` | The style guide, starting with `30-style-guide.md` |
| `rules/agents.md` | The rules for coding agents. Import it in `CLAUDE.md`: `@materia-baseline/rules/agents.md` |
| `toolchain.jsonc` | The one set of tool versions every Materia repository uses |
| `startup.ps1`, `startup.sh` | Set up a machine and a checkout |
| `actions/setup-tools` | Installs the pinned Bun, Node and PNPM on a CI runner |
| `scripts/baseline.ts` | Checks this copy and moves it to another release |
| `scripts/verify-pins.ts` | Checks that `package.json`, `.node-version` and `rust-toolchain.toml` name the pinned versions |

```bash
bun materia-baseline/scripts/baseline.ts check             # is every file as it was released?
bun materia-baseline/scripts/baseline.ts check --release   # the same, compared with the release itself
bun materia-baseline/scripts/baseline.ts update            # move to the newest release
```

## Setting up a machine

Run this after cloning, and again whenever a pin or a lockfile moved. On a machine that is ready, it installs nothing.

```powershell
.\materia-baseline\startup.ps1        # Windows, in PowerShell
```

```bash
bash materia-baseline/startup.sh      # macOS and Linux
```

- **It is for Materia's own machines.** It sets machine-wide defaults and removes other Rust toolchains. An outside
  contributor needs only the versions that the repository's `CONTRIBUTING.md` names.
- **Windows asks for administrator rights only when a step needs them:** the .NET SDKs, long paths, or the machine
  `PATH`. With `-NoElevate` it never asks, and names the steps instead.
- **macOS and Linux do not install .NET.** The script names what is missing and prints the commands.
- **An older copy leaves the machine alone.** The release a machine was set up with is in `~/.materia/baseline-release`.
  A repository with an older one gets only its own Bun, Node, PNPM and Moon, which install side by side.
- **A repository's own steps** go in its `scripts/setup-repository.ts`, which runs last.
- **Add `.prototools` to `.gitignore`.** The script writes it for each checkout.
