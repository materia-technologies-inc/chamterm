---
name: style-review
description: Review a written document against Materia's style guide. Use whenever someone says "review this against the style guide", "style review", "check my writing" or "does this follow the style guide", hands over a draft of prose such as documentation, a README, a post or an email, or asks to resolve a review. Runs the mechanical checks first, cites the guide for every finding, and never rewrites the author's document.
---

# Style review

An author can use a review only if every line says whether it quotes a rule or states a taste. **So every finding cites a
section of the guide, or is filed as a preference.** "This reads better" is never a finding.

- **Read the guide; do not recite it.** It changes, and a rule from memory may no longer be there.
- **Return findings, not a rewritten document.** The author writes, and you report.
- **You run the commands.** The author never has to type one.

This page is part of materia-baseline and is not edited here. Its scripts are in `materia-baseline/skills/style-review/`.
Run them from the root of the repository. **If the repository has a `.claude/style-review.md`, read it first:** it holds
what is particular here, such as product names, registers, and how to view a review. Where the two disagree, it wins.

## The guide

It is in `materia-baseline/guide/`. Read a chapter before you cite it.

| File | Covers | Read it |
| :--- | :----- | :------ |
| `30-style-guide.md` | Core principles, The Test, spelling | Always |
| `31-tone-and-voice.md` | Voice, tone by context, person | When the register seems wrong for the reader |
| `32-grammar-and-punctuation.md` | Punctuation, grammar, capitals | Always |
| `33-word-choice.md` | Preferred words, words to avoid | Always |
| `34-sentence-structure.md` | Sentence length, paragraphs, flow | When the prose is choppy or dense |
| `35-formatting.md` | Headings, lists, numbers, links | When the document has any structure |
| `36-common-mistakes.md` | The mistakes that recur | Always |

## Reviewing

### 1. The mechanical rules

```bash
bun materia-baseline/skills/style-review/scripts/check-style-guide-rules.ts <file.md>...
```

It checks the guide's word lists, British spellings, exclamation points, em dashes, serial commas, bold, and sentence
length, and cites the section of each. An error is a violation, unless the text is a quotation or a name. A warning is a
question: decide it when you read.

### 2. The rules

Read the document against the chapters. Each finding has four parts, or it is left out:

- **Where:** the line, and the text quoted exactly.
- **Which rule:** the file and section, such as `33 §Corporate Jargon`.
- **Why:** one clause.
- **A rewrite:** the replacement itself, not "consider rephrasing".

**Leave alone what is not ours to spell:** code, an API's names, quoted text, and anything that a program parses.

### 3. Facts and shape

- **Check what the document claims** about the product against the code. A wrong fact breaks The Test in guide 30.
- **Check what you add.** A fact in your rewrite needs a source you opened in this session.
- **Look for the passive,** which no script finds. Where the actor is known, name it in the rewrite.
- **Read as the person who arrives with a question.** Does the opening say what the document is for? Is an obvious
  question left unanswered? A wrong order or a missing topic breaks no sentence rule, and often matters most.

### 4. The report

Give it in the conversation, by file and then by line, in two blocks that are never merged:

```text
docs/install.md: 2 violations, 1 preference

VIOLATIONS
  32 §Grammar, line 41
    "the update was shipped on Tuesday"
    Passive, with a known actor.
    → "We shipped the update on Tuesday."

  33 §Corporate Jargon, line 88
    "leverage the cache"
    → "use the cache"

PREFERENCES (no rule cited; ignore freely)
  line 12   Three sentences in a row open with "This".
```

If there are no violations, say so in one line and stop. When the author rewrites a sentence, their words win.

## A marked-up copy

Offer one when the author wants to see the changes in place. It is `<name>.review.md`, beside the document, and the
document itself does not change.

**Start with nothing uncommitted.** Run `git status --porcelain`. If anything is listed, show it and ask whether to commit
it first. If they say no, give the report only: afterwards nobody could tell the review's changes from theirs.

**Let the script mark it up.** Write the whole proposed document to a temporary file, then:

```bash
bun materia-baseline/skills/style-review/scripts/build-review-copy.ts <name>.md <proposed.md>            # dry run
bun materia-baseline/skills/style-review/scripts/build-review-copy.ts <name>.md <proposed.md> --apply
```

It writes `~~deleted~~` and `++inserted++`, or `<del>` and `<ins>` around whole blocks, and refuses to write a copy that
does not resolve to exactly the proposed text. If the document already uses those marks for something else, give the report
only.

The author edits the copy to decide:

| To | They |
| :- | :--- |
| Accept a change | Leave it |
| Reject an insertion | Delete the `++text++` |
| Reject a deletion | Remove the `~~` marks and keep the words |
| Change it | Edit the words inside the marks |

If you edit marks by hand, keep each one inside a single paragraph, start and end it on a word, and never put it across a
heading.

## Resolving

When the author says "resolve the review" or "apply it":

1. **Find the copy:** `git ls-files -co --exclude-standard '*.review.md'`. If there are several, ask which.
2. **Check that nothing else is uncommitted.** The copy itself may be. Otherwise ask, as above.
3. **Do a dry run and report the counts.** It is the author's last chance to see that they rejected more than they meant.
4. **Apply it, and show the difference:**

   ```bash
   bun materia-baseline/skills/style-review/scripts/resolve-review.ts <name>.review.md            # dry run
   bun materia-baseline/skills/style-review/scripts/resolve-review.ts <name>.review.md --apply
   git diff <name>.md
   ```

5. **Commit it** if the repository's rules allow that, and name the document in the message.

Applying stamps the copy with the date, the counts, and a hash of the document. Ask whether to keep the copy as a record or
delete it. If it is kept, move it aside before the next review with `resolve-review.ts <name>.review.md --new-round`.
