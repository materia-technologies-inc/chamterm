# Common rules for coding agents

These rules hold in every Materia repository. A repository's own `CLAUDE.md` imports them and adds what is particular
to it. **Where the two disagree, the repository's own rule wins.**

## How to work

- **Do the work yourself:** one implementation pass, one verification pass. Spawn a subagent only when answering means
  reading across many files. Never spawn one instead of reading the code.
- **One small change, verify it, then the next.** Never break working behavior for a better architecture.
- **Ask for a requirement rather than invent one.**
- **Never touch live infrastructure** unless explicitly asked.
- **Secrets never enter a repository.** A private key, a token or a keyring in the tree is a reason to stop and say so.

## Response style

- Lead with the outcome in a sentence or two; detail after. No preamble, no recap.
- Use the repository's names for things. Do not coin terms.
- State a caveat once or not at all.
- Report faithfully: failed tests with their output, skipped steps as skipped, finished work plainly.

## Language

- **en-US everywhere:** prose, code, comments, commits, identifiers and interface text. The exception is text that
  something outside the repository parses, which keeps the spelling that program expects.
- Prose follows the style guide in `materia-baseline/guide/`, starting with `30-style-guide.md`.
- **Before you create, move or edit a document, read `materia-baseline/rules/documentation.md`.** It says where the
  document goes, what header it carries and how its changes are recorded.
- **Before you create or change a source file, read `materia-baseline/rules/source-headers.md`.** Every source file
  carries a license block, and most carry a change log that each change adds to.

## Branches

| Action | Permission |
| :----- | :--------- |
| Commit or push the current work branch | Free |
| Open or push to a pull request | Ask |
| Create a branch or worktree | Ask |
| Merge or rebase | Ask, every time |
| Push to `main` | Never |
| Merge a pull request into `main`, or start or publish a release | Never: a person does it |

## Tools

- **`pnpm` is the package manager.** Not `npm` or `yarn`, and Bun installs nothing.
- **Scripts and tests run on Bun.** Never Deno.
- **On Windows, run builds in PowerShell**, not Git Bash, which finds different programs.
- **Set up a checkout with `materia-baseline/startup.sh`,** after creating it and after a merge that moved a pin or a
  lockfile. On Windows an agent runs `.\materia-baseline\startup.ps1 -NoElevate`: the plain form can wait for a person
  to approve a prompt. When it names a step that needs administrator rights, ask the person to run the plain form.
- **Toolchain versions change only on purpose,** in materia-baseline, by a person's decision.

## Issues

- **File a GitHub issue only with the `repository-issue` skill,** and only after a person approves it. Never run
  `gh issue create`, which leaves out the issue type.

## Testing

- **A test that has never failed proves nothing.** Break the behavior once and see the test go red.
- **Tests control time.** No fixed sleeps; wait on a condition or a signal.
- **A failure on one platform is a defect** until proven otherwise, never "the environment".
- Every skipped test names an issue and how to reproduce it.

## The baseline

- **Never edit a file under `materia-baseline/`.** It is an exact copy of a release, and a check fails when it differs.
  A fix is made in the materia-baseline repository and released; an addition goes in this repository's own files.
- `bun materia-baseline/scripts/baseline.ts check` says whether the copy is exact; `update` moves it to a newer release.
