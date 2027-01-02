# Documentation rules

These rules say where a document goes, what header it carries and how its changes are recorded. They hold in every
Materia repository. How to write the text is in the style guide, `materia-baseline/guide/`. **Where a repository's own
`CLAUDE.md` disagrees, the repository wins.**

## Table of Contents

- [Where a document goes](#where-a-document-goes)
- [Kinds](#kinds)
- [Names](#names)
- [What stays where it is](#what-stays-where-it-is)
- [The header](#the-header)
- [The change log](#the-change-log)
- [The body](#the-body)
- [Encoding](#encoding)
- [Public repositories](#public-repositories)
- [The checks](#the-checks)

## Where a document goes

```text
<scope>/documentation/<kind directory>/[archive/][<subject>/]<name>.md
```

- **`scope`** is the folder that holds the `documentation/` tree. At the repository's root it is written
  `cross-cutting`. A project inside a repository can have its own tree.
- **The kind directory comes next, always.** Folders below it are free, and group documents by subject.
- **`archive/` sits directly below the kind,** as in `planning/archive/`. A document that is finished or replaced moves
  there and keeps its kind.

Plans, research and runbooks each get a folder, because they gain attachments:

```text
documentation/planning/new-installer/new-installer.md
documentation/planning/new-installer/screens.svg
```

Standards, guides and reference documents are single files in their kind directory, or in a subject folder of it. One
folder never mixes the two forms.

## Kinds

| `kind` | Directory | It is | When it is over |
| :----- | :-------- | :---- | :-------------- |
| `standard` | `standards` | A rule. Breaking it is a defect | Replaced by another |
| `guide` | `guide` | Advice: do this unless you have a reason not to | Replaced by another |
| `plan` | `planning` | Work to be done, in phases | Archived when the work is done or dropped |
| `research` | `research` | An investigation, true on its date. It decides nothing | May be replaced |
| `analysis` | `analysis` | A summary of other documents, kept up to date as they change | Reviewed when its sources change |
| `runbook` | `runbook` | A procedure that a person follows step by step | Kept accurate |
| `reference` | `reference` | What is looked up: requirements, settings, decisions | Kept accurate |

- **Standard or guide?** Ask what happens when somebody ignores it. A standard leads to an issue, a guide to a review
  comment.
- **Research or analysis?** Research may go out of date. An analysis that is out of date is a defect.
- **Decision records** are `reference`, in `reference/decisions/`, numbered in order. An accepted record's text is not
  rewritten; a later record replaces it.

## Names

- **Lowercase, with hyphens,** folders included. Windows and macOS ignore case and Linux does not, so a mixed-case name
  can work on one machine and fail on another.
- **A name does not repeat its kind:** `planning/installer/installer.md`, not `installer-plan.md`.
- **A document that is its folder's subject takes the folder's name.**
- **A number in front** (`10-`, `20-`) only where documents are read in order.

## What stays where it is

These keep their place, and carry no header and no change log:

- `README.md`, `CLAUDE.md`, `CONTRIBUTING.md` and the license files;
- everything in `.claude/` and `.github/`;
- `materia-baseline/`, which is an exact copy;
- files a program generates or a test reads.

A skill's `SKILL.md` has a header that Claude Code reads. Never rename or remove its fields.

## The header

```yaml
---
kind: plan                  # agrees with the folder
scope: cross-cutting        # agrees with the path
status: active              # draft, active, superseded or archived
confidence: high            # high, medium or speculative
version: '1.2'              # in quotes
created: 2026-07-21
updated: 2026-07-27         # the last change to the text
last-reviewed: 2026-07-27   # the last time somebody confirmed that it is true
owners:
  - Full Name
open-questions: []          # what the document leaves open, one line each
related: []                 # other documents, by their path from the repository's root
tags: []
---
```

| Optional field | For |
| :------------- | :-- |
| `superseded-by` | Required when the status is `superseded`: the path of the replacement |
| `blocked-on` | A plan that waits on purpose. Say what it waits for |
| `half-life` | Research and analysis: `fast` asks for a review after 3 months, `slow` after 12, and `stable` never. Without it, `stable` |

- **Everything in `archive/`** has the status `archived` or `superseded`.
- **`open-questions` lists what is still open,** and leaves out what is settled.
- **A document in another repository** is named with the repository first:
  `materia-baseline:documentation/planning/materia-baseline/materia-baseline.md`.

## The change log

Every document with a header ends with one:

```markdown
## Change Log

| Date       | Version | Author              | Change  |
| :--------- | :------ | :------------------ | :------ |
| 2026-07-27 | 1.1     | Full Name & Claude  | **Sorting is a phase of its own** (Full Name)<br><br>**The risks are listed** |
| 2026-07-21 | 1.0     | Full Name           | Created |
```

- **Newest first,** and one row per day. A second change on a day goes at the front of that day's row, before a
  `<br><br>`, and keeps its version.
- **Each change starts with what changed, in bold.**
- **The top row's date and version equal the header's** `updated` and `version`.
- **The author is the person whose session it was,** with `& Claude` when Claude helped.
- **A decision names who made it,** in parentheses.

## The body

1. A title, then two to four sentences that say what the document is and why it exists.
2. A table of contents, with working links, once the document is 120 lines or longer.
3. A language on every code block; `text` when there is none.
4. Research and analysis cite their outside sources in footnotes, defined under `## Citations`. Other documents may link
   in the text. Never cite a source you have not checked.
5. Diagrams in Mermaid, with fewer than 30 nodes, and with the same content in words.
6. Tables of fewer than eight columns.

## Encoding

UTF-8 **with a byte-order mark**, and LF line endings. The files in `materia-baseline/` have no mark and are left as
they are. **No formatter runs on Markdown:** it can remove the mark, and it breaks tables and wrapped text.

## Public repositories

A public repository's documents never quote, link to or name a document or any other file in a private one. That
includes paths, scripts, settings, branches and pull requests, and the header's `related`. A product's name is public.

## The checks

Materia's lint checks these rules by number. Rules 1 to 11 and 13 are errors; rule 12 only warns.

| # | Rule |
| -: | :--- |
| 1 | The header is present and complete, and its values are valid |
| 2 | `kind` and `scope` agree with the path |
| 3 | Everything in `archive/` is `archived` or `superseded` |
| 4 | A superseded document names its replacement |
| 5 | Every link inside the repository works |
| 6 | Every `related` entry exists, and a public repository's names nothing private. An analysis lists every document it links to |
| 7 | A long document has a table of contents |
| 8 | Every code block has a language |
| 9 | Every citation is defined, and every definition is used |
| 10 | The byte-order mark is there |
| 11 | There is a change log |
| 12 | Warnings: a review that is overdue, a plan with no change for 90 days, a change log that disagrees with the header, an open question the header leaves out |
| 13 | A folder does not mix single files and folders, and names are lowercase |
