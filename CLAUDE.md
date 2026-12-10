# CLAUDE.md

The agent rulebook for ChamTerm. **It holds only what an agent must know before touching anything.** Rationale and
detail live in `docs/`. Before adding a paragraph here, ask: *would an agent do the wrong thing without this, on a
task it has not started yet?* If not, it belongs in a code comment or a document.

## 1. What ChamTerm is

A cross-platform terminal (Windows and macOS first, Linux later) for running CLI agents such as Claude Code next to
build and test sessions, with its terminals organized into named, colored tab groups.

- **What to build:** `docs/product/product-requirements.md`
- **The order to build it in:** `docs/product/build-test-deploy-plan.md`. Work follows its steps, one at a time;
  do not start a step whose predecessor is not done.
- **The technology is not chosen yet.** The first trial, on Tauri and Rust, was removed on 2026-12-09 (Mark).
  Three proofs of concept are in `spikes/`: Electron, Electrobun, and two native clients. Until the choice is
  recorded in `docs/adr/` and the plan is revised, write no product code outside `spikes/`.
- **The layout of the tree:** `README.md`.

## 2. How to work

- **Do the work yourself; one implementation pass, one verification pass.** Spawn a subagent only when answering
  means reading across many files. Never spawn one instead of reading the code.
- **One small change, verify it, then the next.** Never break working behavior for a better architecture.
- **Ask for a requirement rather than invent one.** An unsettled choice goes in the document's `open-questions`
  and to Mark.
- **Ask Mark questions inline, in the reply,** short and numbered so he can answer by number. He often reads
  on his phone.
- **macOS is tested on GitHub's runners** (`macos-latest`); there is no Mac fleet. A frame rate measured on a
  runner is not proof: runners have no real GPU and vary from run to run.

## 3. Response style

- Lead with the outcome in a sentence or two; detail after. No preamble, no recap.
- Use the repository's names for things. Do not coin terms.
- Report faithfully: failed tests with their output, skipped steps as skipped.
- **en-US** everywhere: prose, code, comments, commits, identifiers.

## 4. Names

- **ChamTerm** wherever a person reads it: window titles, menus, installers, documents.
- **`chamterm`** for the binary, CLI and config directory.
- Bundle identifier: **`tech.materia.chamterm`**.

## 5. Branches

| Action | Permission |
| :----- | :--------- |
| Commit or push the current work branch | Free |
| Open or push to a pull request | Ask |
| Create a branch or worktree | Ask |
| Merge or rebase | Ask, every time |
| Push to `main` | Never |
| Merge a pull request, or start or publish a release | Never: Materia gates both |

## 6. Rules that bite

- **Every platform difference sits in one module per concern**, never scattered through call sites.
- **Nothing reaches the network except the opt-in update check.** No other HTTP client, no telemetry.
- **Every instance is its own process.** Never route instances through one process; a crash must stay in its
  instance.
- **Keyboard input belongs to the program in the terminal** unless ChamTerm binds that key. Never swallow a key
  ChamTerm does not use.
- **On Windows, run builds in PowerShell**, not Git Bash.
- Package manager: **`pnpm`**. Not `npm` or `yarn`.
- **Never Deno.** Scripts run on Bun. The toolchain is the Materia standard: `docs/plans/chameleon-environment.md`.

## 7. Commands

Filled in as the plan's steps land. Until then, only the spikes have commands. The Electron spike's, run in
`spikes/electron-poc/`, are below; each other spike's `notes.md` gives its own:

| Task | Command |
| :--- | :------ |
| Install | `pnpm install` |
| Run | `pnpm start` |
| Type check | `pnpm check` |
| Checks in a real window | `bun check.ts` |

## 8. Testing

- **A test that has never failed proves nothing.** Break the behavior once and see the test go red.
- **Tests control time.** No fixed sleeps; wait on a condition or a signal.
- **The PTY is tested on Windows and macOS in CI.** A failure on one is a defect, never "the environment".
- Every skipped test names an issue and how to reproduce it.
- Manual checks on Windows skip vim and btm (Mark).

## 9. Documents

Planning and requirements documents in `docs/` carry YAML front matter (`kind`, `status`, `version`, `created`,
`updated`, `owners`, `open-questions`, `related`) and end with a **Change Log** table, newest first:

```markdown
| Date       | Version | Author              | Change  |
| :--------- | :------ | :------------------ | :------ |
| YYYY-MM-DD | 1.2     | Mark Stega & Claude | **What changed** (who decided it): detail<br><br>**A second change that day**: detail |
```

**One row per day.** Each entry opens with its title or key point in bold. A day's entries share one row, separated by
`<br><br>`, newest first, so that the log reads ever earlier going down, within a row and across rows; the row
carries the day's latest version.

Any change to a document updates `updated`, raises `version`, and adds or extends today's row. The author is the
session's git user, plus `& Claude` when AI-assisted. A decision records who made it, in parentheses.

**Draft, then freeze.** A requirements or plan document is drafted and changed iteratively, each change a new
version and change-log row, until Mark says to freeze it. Freezing sets `status: final`, `version: '1.0'`,
`created` and `updated` to that day, empties `open-questions`, and replaces the change log with a single 1.0 row
dated that day. The product requirements were frozen on 2026-12-09.
