# materia-baseline, copied

This directory is an exact copy of one release of
[materia-baseline](https://github.com/materia-technologies-inc/materia-baseline); `manifest.json` says which.
**Do not edit it.** A check fails when a file differs, and an update refuses to run. Make a fix there, and an addition
in this repository's own files.

| Path | What it is |
| :--- | :--------- |
| `guide/` | The style guide, starting with `30-style-guide.md` |
| `rules/agents.md` | The rules for coding agents. Import it in `CLAUDE.md`: `@materia-baseline/rules/agents.md` |
| `rules/documentation.md` | The rules for documents: where one goes, its header and its change log |
| `rules/source-headers.md` | The rules for source file headers: the license block, the years and the change log |
| `skills/repository-issue` | The skill that files GitHub issues. [Set it up](skills/repository-issue/references/setup.md) once in each repository |
| `skills/style-review` | The skill that reviews a document against the style guide |
| `toolchain.jsonc` | The one set of tool versions every Materia repository uses |
| `startup.ps1`, `startup.sh` | Set up a machine and a checkout |
| `actions/setup-tools` | Installs the pinned Bun, Node and PNPM on a CI runner |
| `scripts/baseline.ts` | Checks this copy and moves it to another release |
| `scripts/verify-pins.ts` | Checks that `package.json`, `global.json`, `.node-version` and `rust-toolchain.toml` name the pinned versions; `--apply` writes them |
| `scripts/source-headers.ts` | Checks the header of every source file; `--apply` writes the ones that are missing |
| `tsconfig.json` | Type-checks the scripts here by their own settings, not the repository's. It needs `@types/bun` installed |

```bash
bun materia-baseline/scripts/baseline.ts check             # is every file as it was released?
bun materia-baseline/scripts/baseline.ts check --release   # the same, compared with materia-baseline itself
bun materia-baseline/scripts/baseline.ts update            # move to the newest release
bun materia-baseline/scripts/verify-pins.ts --apply        # then write the pins it moved into the repository's files
```

## The skills

Claude Code finds a skill only in `.claude/skills/`, so `update` also writes each skill's `SKILL.md` there, and `check`
compares it. Commit both. The rest of a skill stays in this directory. What is particular to a repository goes in files of
its own: `.claude/repository-issue/` for issues, and `.claude/style-review.md` for style reviews.

**Coming from `1.0.0-preview.5` or older,** run `update` twice. The first run uses the older tool, which does not write
the skills, and `check` fails until the second one has.

**If the repository checks its own spelling,** exempt `skills/style-review/scripts/word-map.ts`. It lists British spellings
so that the style review can find them.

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
  A repository with an older one gets only its own .NET SDKs, Bun, Node, PNPM and Moon, which install side by side.
- **A CI runner that is kept between jobs** uses `startup.sh --ci`. It installs exactly the versions this copy pins,
  whatever the runner had, and leaves out the shell profiles and the repository's own steps. Proto versions unused for
  30 days are removed, except inside a job.
- **Proto's plugins come from a new address.** Proto's makers renamed themselves, and Proto 0.64.0 still asks the old
  one, which refuses downloads. The scripts write the new address into `~/.proto/.prototools`, which is enough to run the
  tools in every checkout. `proto install`, `regen`, `clean` and `status` do not read it there: before running one
  yourself, set `PROTO_BUILTIN_REGISTRY_NAMESPACE=titon`.
- **Superseded .NET SDKs and Playwright browsers** are listed on macOS and Linux, and deleted only when
  `MATERIA_PRUNE_TOOLCHAINS` or the first line of `~/.materia/prune-toolchains` is `delete`; `off` skips the step.
- **A repository's own steps** go in its `scripts/setup-repository.ts`, which runs last.
- **Add `.prototools` to `.gitignore`.** The script writes it for each checkout.
