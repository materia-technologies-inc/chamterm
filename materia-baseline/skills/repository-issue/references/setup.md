# Setting up a repository for issues

A repository adds two files of its own in `.claude/repository-issue/`. Neither is part of the baseline's copy. In a public
repository both files are public, so name no customer there who has not agreed to it.

## `vocabulary.jsonc`

```jsonc
{
  // The parts of the repository that a fix can land in. At least one.
  "areas": {
    "app": { "display": "App", "description": "The windows, tabs and settings" },
    "build": { "display": "Build", "description": "Scripts, packaging and CI" }
  },
  // Optional: who hit the problem. Leave it out, and issues have no "Raised by" section.
  "sources": {
    "external": { "display": "External", "description": "Raised by someone outside Materia" }
  },
  // Optional: labels that something else applies, so that ensure-labels.ts creates them too.
  "extraLabels": [{ "name": "needs-design", "color": "8B6DB3", "description": "Waiting for a design" }],
  // Optional: labels that ensure-labels.ts --prune deletes, if no issue carries them.
  "retiredLabels": ["bug", "enhancement"]
}
```

An area is where the fix lands, and a source is who is waiting for it. A few broad areas work better than many narrow
ones. Types, priorities, and `blocked` are the same in every repository. A description has at most 100 characters.

## `triage.md`

Optional, and worth writing once an issue has been filed in the wrong place. It answers two questions:

- **Where does a defect come from?** The questions to ask, in order, and the area each answer leads to.
- **What is not a bug here?** Known, deliberate, or expected behavior that has been mistaken for one.

## The labels

A person creates them, since it changes the repository on GitHub:

```bash
bun materia-baseline/skills/repository-issue/scripts/ensure-labels.ts            # says what it would do
bun materia-baseline/skills/repository-issue/scripts/ensure-labels.ts --commit
```

The organization must also have the four issue types Bug, Feature, Task, and Tech Debt.

## The issue forms

Optional. Name them `bug.yml`, `feature.yml`, `task.yml`, and `tech-debt.yml` in `.github/ISSUE_TEMPLATE/`, with the
headings of `file-issue.ts --print-template <type>` as their labels, and check them in CI:

```bash
bun materia-baseline/skills/repository-issue/scripts/verify-forms.ts
```
