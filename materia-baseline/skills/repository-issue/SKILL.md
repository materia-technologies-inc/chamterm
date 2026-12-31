---
name: repository-issue
description: File GitHub issues on this repository. Use whenever someone says "file an issue", "raise an issue", "open a ticket", "log a bug" or "we should track that", when a defect or follow-up surfaces during other work and should be tracked, and to file a batch of issues from a findings or plan document. Finds where the fix belongs, checks for duplicates, drafts to one template, and files with the right issue type, labels and owner, only after a person approves.
---

# Repository issues

An issue names where the fix lands, shows that you looked, and is filed once. **You do the thinking:** the triage, the
prose and the judgment. **`file-issue.ts` does what must not vary:** the vocabulary, the shape of the body, the duplicate
search and the calls to GitHub.

This page is part of materia-baseline and is not edited here. Its scripts and references are in
`materia-baseline/skills/repository-issue/`. Run every command from the root of the repository. What is particular to this
repository is in `.claude/repository-issue/`:

| File | What it holds |
| :--- | :------------ |
| `vocabulary.jsonc` | The areas a fix can land in, and the sources an issue can come from |
| `triage.md` | How to find the layer a defect comes from here, and what looks like a bug and is not |

**Read `triage.md` before you draft,** if it is there. If `vocabulary.jsonc` is missing, the repository is not set up yet:
follow `references/setup.md`.

## Rules

1. **Never file without a person's approval.** See [Review mode](#review-mode).
2. **Only `file-issue.ts` creates an issue.** Never `gh issue create`, which leaves out the issue type, and never the
   GitHub API or web form on someone's behalf.
3. **Every issue has an owner.** `--assignee` takes one or more GitHub logins. There is no default. If you do not know who
   owns it, ask. Do not pick the person you are talking to because they are there.
4. **Never invent a label, area, source, type, or priority.** Read them with `--list-values`. If none fits, say so and ask.
5. **Name where the fix lands,** not where the symptom shows. If you cannot tell, write "unknown, needs triage" and say
   what you ruled out.
6. **One root cause, one issue.** Two symptoms of one cause are one issue, with several areas. A title with "and" in it is
   usually two issues.
7. **Look for a duplicate yourself.** Search open and closed issues, and the tree for a `TODO`, a skipped test or a plan
   that already covers it. The script searches too, but only for the words of your title.
8. **Verify the finding first.** It needs a concrete failure: these inputs, this wrong result. Read the current code
   yourself. Never file something whose only support is another agent's report. See `references/verification.md`.
9. **Mind who can read it.** Anyone can read an issue in a public repository. Leave out customers' names, secrets,
   internal addresses and private details. The dry run says when the repository is public.
10. **Never pass `--force`.** It files a second copy of an issue, and is for a person who has read the first.

## Review mode

Settle first whether the person wants to read the draft before it is filed:

- **Review** is the default. They see the whole dry run, the body included, and say yes to it. An earlier "yes, that's a
  bug" is not approval, and neither is a yes to a summary.
- **File on agreement:** they agree that the issue should be filed, and you file it without showing the body. Use it only
  when they said so in this session, or in a standing instruction that covers this issue.

If nothing says which, ask once: "Do you want to review the draft before I file it?" An unclear answer means review.
**In either mode, a `DUPE` line stops you.** Report it and ask.

## One issue

1. **Establish the facts:** the exact behavior or error text, where it comes from, the files that would change, and which
   areas it touches. Say what you could not establish. Disagree with the person if the evidence does.
2. **Read the values and get the template.** Write the draft in a temporary directory, not in the repository:

   ```bash
   bun materia-baseline/skills/repository-issue/scripts/file-issue.ts --list-values
   bun materia-baseline/skills/repository-issue/scripts/file-issue.ts --print-template bug > <temporary>/issue.md
   ```

3. **Fill the sections.** Keep every heading as it is. Leave `Area` and `Raised by` empty, because the script fills them.
   An optional section with nothing to say stays empty. See `references/issue-body.md`.
4. **Dry run:**

   ```bash
   bun materia-baseline/skills/repository-issue/scripts/file-issue.ts \
     --title '<scope>: <symptom>' --type bug --area <area> --assignee <login> --body-file <temporary>/issue.md
   ```

5. **Stop, in review mode.** Show the person the whole output, word for word, and wait. If they want a change, edit the
   draft and go back to step 4.
6. **File it:** run the same command with `--commit --token <token>`. The token covers exactly what the dry run showed, so
   a changed draft is refused.
7. **Report the URL.** Both `CREATED` and `TYPE-SET` must have been printed. If `TYPE-SET` is missing, run the command the
   script gives.

For several issues from one document, follow `references/batch-mode.md`.

## Titles

`<scope>: <symptom or outcome>`, in 10 to 72 characters. The scope is the component or subsystem. A bug states its symptom
in the present tense; anything else states its outcome as an instruction. No type in front, and no period.

| Title | Verdict |
| :---- | :------ |
| `session restore: a tab opens in the wrong directory after a crash` | Good: the scope, then what happens |
| `build: sign the Windows installer` | Good: the outcome |
| `Bug: tabs broken` | The type is in the title, with no scope and no symptom |
| `Fix restore.ts` | A fix nobody agreed on, and no symptom |

## Exit codes

| Code | Meaning | What to do |
| :--- | :------ | :--------- |
| 0 | Done, or a clean dry run | Go on |
| 2 | A mistake; nothing was filed | Read the message, which names it |
| 3 | Already filed | Tell the person, and offer `--comment-on` |
| 4 | `gh` failed | Tell the person, with the output. In a batch, some may be filed |
| 5 | Filed, without its type | Run the `--set-type` command it printed |
| 6 | Filed, but the number is not in the source document | Report the number |
