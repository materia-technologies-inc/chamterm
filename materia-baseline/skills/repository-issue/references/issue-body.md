# The issue body

GitHub writes a submitted issue form as `### <field label>` and the value, with `_No response_` for an empty optional
field. The template has the same headings, so an issue filed by an agent reads like one filed through the form.
`scripts/taxonomy.ts` holds the headings, and `scripts/verify-forms.ts` checks the forms against them.

The one difference is a comment at the end, which readers do not see. The duplicate search looks for its fingerprint:

```html
<!-- repository-issue v1 fingerprint=7a1c9e02 filed-by=agent -->
```

## Sections

Every type starts with **Summary** (required), **Area** and, where the repository names sources, **Raised by**. Then:

| Type | Required | Optional |
| :--- | :------- | :------- |
| Bug | Layer of origin, What happens, Reproduction, Expected | Evidence, Root cause (if known), Affected files, Additional context |
| Feature | Where the work lands, What and why, Proposed API or behavior | Alternatives considered, Additional context |
| Task | Where the work lands, Description, Acceptance criteria | Additional context |
| Tech Debt | Where the work lands, What is wrong, Why it hurts | Proposed remedy, Risk if deferred, Additional context |

The script refuses a missing or renamed required section, a placeholder such as `TBD`, and text above the first heading.

## A bug, filled in

```markdown
### Summary

After a crash, a restored tab opens in the home directory instead of the one it was in. Anyone who works in several
checkouts has to find their place again in every tab.

### Layer of origin

The session file, which is written before the shell reports its directory. The restore itself is right.

### What happens

The session file is saved when a tab opens and when the window closes. A crash skips the second save, so the file still
holds the directory from the first one.

### Reproduction

1. Open a tab and run `cd` to another directory.
2. End the application's process.
3. Start it again. The tab is in the home directory.

### Expected

The tab opens in the directory it was in.

### Affected files

- `src/host/session.ts`
```

It names the cause's layer, states the mechanism and not only the symptom, and can be followed from the start.

## Style

Follow the guide in `materia-baseline/guide/`. State what the code does now, in the present tense. Quote error text
exactly. Name files by their path from the repository's root.
