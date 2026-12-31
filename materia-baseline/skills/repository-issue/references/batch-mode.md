# Several issues from one document

For turning a findings document, or the follow-ups of a plan, into issues, and writing their numbers back into it. Each
entry gets the same triage and verification as a single issue. What a batch saves is approvals: one for the set.

1. **Read the document and propose one table:** title, type, areas, owner, priority, the failure that shows the finding is
   real, and any duplicate. Group by root cause, since several bullets are often one issue. An entry with no concrete
   failure is not ready.
2. **Settle the owner of each entry.** One name on every row is usually wrong. Ask where the document does not say.
3. **Get the table approved as a set,** then write one body file per issue, from `--print-template`, in a temporary
   directory.
4. **Write the plan file,** one JSON object per line:

   ```json
   {"title": "build: sign the Windows installer", "type": "task", "areas": ["build"], "assignees": ["octocat"], "body_file": "/tmp/issues/01.md", "source_doc": "docs/plans/release.md", "anchor": "**Sign the installer.**"}
   ```

   | Key | Required | Value |
   | :-- | :------- | :---- |
   | `title`, `type`, `body_file` | yes | Text |
   | `areas`, `assignees` | yes | Lists, with at least one value |
   | `sources` | no | A list |
   | `priority` | no | `urgent`, `low`, or `normal` |
   | `blocked` | no | `true` adds the `blocked` label |
   | `source_doc` and `anchor` | no | Together: where to write the number |

5. **Dry run:** `file-issue.ts --batch <plan.jsonl>`. It prints every body in full, and one token. In review mode, show all
   of it: one token files everything, so a body nobody read is filed with the rest.
6. **File:** the same command with `--commit --token <token>`.

## The numbers in the document

The anchor is exact text that is in the document once, usually the bold start of a bullet. The script checks that before
it files anything, then adds a link after it: `**Sign the installer.** ([#12](…))`. Keep the bullet: the document says
what was found, and the issue tracks it.

## When it stops partway

Fix the cause and run the dry run again, then the same command with the token it prints. Issues already filed are found by
their fingerprint and printed as `SKIP`, and their numbers are written where they are missing. If a type was not set, run
the `--set-type` command that was printed.
