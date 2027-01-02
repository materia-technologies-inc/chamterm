# Source file headers

Every source file in a Materia repository starts with a license block, and most carry a change log below it. These rules
say what each one holds. `materia-baseline/scripts/source-headers.ts` checks them, and writes what it can.

## Table of Contents

- [The license block](#the-license-block)
- [The years](#the-years)
- [The change log](#the-change-log)
- [Other languages](#other-languages)
- [Other owners' work](#other-owners-work)
- [What carries no header](#what-carries-no-header)
- [The script](#the-script)
- [In the build and in CI](#in-the-build-and-in-ci)
- [Setting it up](#setting-it-up)

## The license block

It is the first thing in the file. Only a line that a program needs first, such as `#!/usr/bin/env bash` or
`// swift-tools-version:6.0`, comes before it.

```ts
/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2026-12-28  Mark Stega & Claude
 *              Created
 *
 *  2027-01-02  Mark Stega & Claude
 *              Refuses an empty name, which was written as a blank line
 */
```

- **A public repository's license is `MIT`.** A private repository's is `SEE LICENSE IN License.md`, and it has that
  file at its root.
- **Nothing else goes in the block,** except a notice about where the file came from, after a blank line. A program that
  writes source adds `This work is program generated and should not be edited.`
- A description of the file, such as `@fileoverview`, is a comment of its own below the change log.

## The years

- **The first year is the one the file was added in,** and it never changes.
- **The last year is the current one,** in every file, whether or not the file changed: `Copyright 2026 - 2027`.
- **A file added this year has one year:** `Copyright 2027`.
- **A baseline release moves the last year.** `--apply` then updates every file, so no check starts to fail on January 1.
- The same form is used wherever a file names our copyright: `LICENSE`, package metadata, and the text that a generator
  writes. A document, such as `License.md`, is changed by hand.

## The change log

- **These need one:** `.ts`, `.tsx`, `.mts`, `.cts`, `.cs`, `.java`, `.rs` and `.swift`. Declaration files (`.d.ts`) and
  program-generated files do not. Any other source file may have one.
- **It comes right after the license block,** with a blank line between them.
- **An entry is a date and an author, then what changed on the lines below.** The newest entry is last, and a blank line
  separates entries.
- **The first entry says `Created`,** with the date the file was added and who added it. After a squash merge, Git knows
  only the day of the merge: correct the date by hand if you know the real one.
- **Every change to the code adds an entry.** A change to the license block alone does not, and neither does a bot's
  commit. Say what changed and why, for someone who has the code but not the history.
- **The author is the Git user who makes the change.** Add `& Claude` when Claude helped.

## Other languages

The text is the same everywhere, and the comment marks are the language's own.

| Files | License block | Change log |
| :---- | :------------ | :--------- |
| `.ts`, `.tsx`, `.mts`, `.cts` | `/** … */` with `@license` | Required, in `/* … */` |
| `.java` | `/** … */` with `@license` | Required, in `/* … */` |
| `.js`, `.jsx`, `.mjs`, `.cjs` | `/** … */` with `@license` | Optional |
| `.cs`, `.rs`, `.swift` | `//`, with an empty `//` first and last | Required, in `//` |
| `.scss` | `//`, with an empty `//` first and last | Optional |
| `.css` | `/* … */` | Optional |
| `.razor` | `@* … *@` | Optional |
| `.svelte`, `.vue` | `<!-- … -->` with `@license` | Optional |
| `.ps1`, `.psm1`, `.sh`, `.py`, `Dockerfile` | `#`, with an empty `#` first and last | Optional |

## Other owners' work

- **Never change another owner's copyright line,** its years included.
- **A file derived from someone else's work** keeps their notice in our license block, after our own lines and a blank
  one.
- **A file that is wholly someone else's** keeps its own header. Name it under `exclude`.

## What carries no header

- Anything in `materia-baseline/`, which is an exact copy.
- Anything in a documents folder, such as `documentation/research/`, which quotes code. Code in another folder with that
  name, such as `source/documentation/`, does carry one.
- Build output and dependencies: `node_modules/`, `bin/`, `obj/`, `.generated*/`, `.destination*/`.
- Files without comments, and configuration, markup and data: `.json`, `.toml`, `.yml`, `.html`.
- What the repository's `exclude` list names, such as a fixture that a test reads line by line.

## The script

Run it from the root of the repository:

```bash
bun materia-baseline/scripts/source-headers.ts                      # Checks every file
bun materia-baseline/scripts/source-headers.ts --base origin/main   # And that each file this branch changed has an entry
bun materia-baseline/scripts/source-headers.ts --apply              # Writes what it can
bun materia-baseline/scripts/source-headers.ts website tests        # Checks only the files in those folders
```

`--apply` writes the license blocks, the years, and the `Created` entry of a file with no change log, which it dates from
Git. It needs the full history, not a shallow clone. It names what is left for a person: a log in the wrong place,
entries that run together, and a file that starts with another owner's notice. Read the difference before you commit it,
and run the repository's own build and tests: a generator or a test can hold the header's text.

## In the build and in CI

- **Every build checks the headers.** A repository's build command runs the script after its generators, and fails when
  the script does. A build of one project can name that project's folder.
- **CI runs it with `--base`,** which also asks for the change log entries. A repository with no build command relies on
  this check alone.

## Setting it up

Write `source-headers.jsonc` at the root of the repository:

```jsonc
{
  // What follows "SPDX-License-Identifier:".
  "license": "MIT",
  // Optional. Files that carry no header, as globs, each with a comment that says why.
  "exclude": [],
  // Optional. Generated files that Git ignores, as globs. Their license block is checked when they are there.
  "generated": ["app/.generated/**"],
  // Optional. The notices that a file derived from someone else's work may carry, line by line. Any other fails.
  "notices": [["Original source: https://example.com/library", "Original copyright: Copyright 2021 Example"]]
}
```

Then run the script with `--apply`, and add the check to the build and to CI. `--base` needs a checkout with `fetch-depth: 0`.
