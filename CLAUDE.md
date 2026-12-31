# CLAUDE.md

@materia-baseline/rules/agents.md

The agent rulebook for ChamTerm. The rules every Materia repository shares are imported above, and this file adds
ChamTerm's. **It holds only what an agent must know before touching anything.** Rationale and
detail live in `documentation/`. Before adding a paragraph here, ask: *would an agent do the wrong thing without this, on a
task it has not started yet?* If not, it belongs in a code comment or a document.

## 1. What ChamTerm is

A cross-platform terminal (Windows and macOS first, Linux later) for running CLI agents such as Claude Code next to
build and test sessions, with its terminals organized into named, colored tab groups.

- **What to build:** `documentation/reference/product-requirements.md`
- **The order to build it in:** `documentation/planning/build-test-deploy-plan/build-test-deploy-plan.md`. Work
  follows its steps, one at a time; do not start a step whose predecessor is not done.
- **The technology is Electron:** [ADR 0001](documentation/reference/decisions/0001-use-electron.md), 2026-12-26 (Mark,
  after Simon's review). `spikes/electron-poc` is the starting point; the other spikes stay as evidence. Product code
  goes in `src/`, in the plan's three layers.
- **The layout of the tree:** `README.md`.

## 2. How to work

- **An unsettled choice** goes in the document's `open-questions` and to Mark.
- **Ask Mark questions inline, in the reply,** short and numbered so he can answer by number. He often reads
  on his phone.
- **macOS is tested on GitHub's runners** (`macos-latest`); there is no Mac fleet. A frame rate measured on a
  runner is not proof: runners have no real GPU and vary from run to run.

## 3. Names

- **ChamTerm** wherever a person reads it: window titles, menus, installers, documents.
- **`chamterm`** for the binary, CLI and config directory.
- Bundle identifier: **`tech.materia.chamterm`**.

## 4. Rules that bite

- **Every platform difference sits in one module per concern**, never scattered through call sites.
- **Nothing reaches the network except the opt-in update check.** No other HTTP client, no telemetry.
- **Every instance is its own process.** Never route instances through one process; a crash must stay in its
  instance.
- **Keyboard input belongs to the program in the terminal** unless ChamTerm binds that key. Never swallow a key
  ChamTerm does not use.

## 5. Commands

Filled in as the plan's steps land. The product's, run at the root:

| Task | Command |
| :--- | :------ |
| Install | `pnpm install` |
| Type check | `pnpm check` |
| Lint, the layer rules included | `pnpm lint` |
| Unit tests, then the terminal session tests | `pnpm test`; one file: `bun test ./src/ui/window-title.test.ts` |
| Terminal session tests alone | `node --test tests/pty/session.check.ts` |
| Build and run | `pnpm start` |
| Checks in a real window | `pnpm build`, then `pnpm test:window` |
| Package | `pnpm run package`, into `release/` |
| Measure a packaged app | `bun tests/measure/measure.ts <executable>` |

The Electron spike's, run in `spikes/electron-poc/`; each other spike's `notes.md` gives its own:

| Task | Command |
| :--- | :------ |
| Install | `pnpm install` |
| Run | `pnpm start` |
| Type check | `pnpm check` |
| Checks in a real window | `bun check.ts` |

## 6. Testing

- **The PTY is tested on Windows and macOS in CI.** A failure on one is a defect, never "the environment".
- **The tests in `tests/pty/` run on Node, not Bun** (Mark), the one exception to the common rule: node-pty gives no
  output under Bun on macOS and Linux ([oven-sh/bun#25822](https://github.com/oven-sh/bun/issues/25822)).
- Manual checks on Windows skip vim and btm (Mark).

## 7. Documents

Documents live in `documentation/<directory>/`, which says their `kind`:

| `kind` | Directory | What it is | Form |
| :----- | :-------- | :--------- | :--- |
| `plan` | `planning` | Work to be done, in steps | `<name>/<name>.md` |
| `runbook` | `runbook` | A procedure that a person follows | `<name>/<name>.md` |
| `reference` | `reference` | What is looked up: requirements, configuration, and decisions in `decisions/` | `<name>.md` |

One that is over moves to `archive/` directly below its directory. Names are lower case, with hyphens. The files are
UTF-8 **with a BOM**, and no formatter runs on them.

Each document but a `README.md` carries a YAML header (`kind`, `scope: cross-cutting`, `status`, `confidence`,
`version`, `created`, `updated`, `last-reviewed`, `owners`, `open-questions`, `related`, `tags`) and ends with a
**Change Log** table, newest first. `status` is `draft`, `active`, `superseded` or `archived`; a superseded one names
its successor in `superseded-by`.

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
version and change-log row, until Mark says to freeze it. Freezing sets `status: active`, `version: '1.0'`,
`created` and `updated` to that day, empties `open-questions`, and replaces the change log with a single 1.0 row
dated that day. The product requirements were frozen on 2026-12-09, and the build, test and deploy plan on 2026-12-28.

**A finished step is dated.** Each **Done when** item in the plan ends with the date it was checked, as in
(2026-12-28) (Mark).
