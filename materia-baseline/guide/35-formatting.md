---
kind: guide
scope: materia
status: active
confidence: medium
version: '1.0'
created: 2026-12-28
updated: 2026-12-28
last-reviewed: 2026-12-28
owners:
  - Mark Stega
open-questions: []
related: []
tags: []
---

# Style Guide — Formatting Rules

## Table of Contents

- [General Principle](#general-principle)
- [Headings](#headings)
  - [Hierarchy](#hierarchy)
  - [Capitalization](#capitalization)
  - [Headings Should Be Descriptive](#headings-should-be-descriptive)
  - [Heading Formatting Rules](#heading-formatting-rules)
- [Lists](#lists)
  - [Bullet Lists](#bullet-lists)
  - [Numbered Lists](#numbered-lists)
  - [Nested Lists](#nested-lists)
- [Numbers](#numbers)
  - [Spell Out vs. Digits](#spell-out-vs-digits)
  - [Consistency Within a Sentence](#consistency-within-a-sentence)
  - [Large Numbers](#large-numbers)
  - [Percentages](#percentages)
  - [Money](#money)
  - [Dates](#dates)
  - [Time](#time)
  - [Phone Numbers](#phone-numbers)
  - [Ranges](#ranges)
- [Emphasis](#emphasis)
  - [Bold](#bold)
  - [Italics](#italics)
  - [Underlining](#underlining)
  - [ALL CAPS](#all-caps)
- [Links](#links)
  - [Link Text](#link-text)
  - [Link Placement](#link-placement)
- [Tables](#tables)
  - [Table Guidelines](#table-guidelines)
- [Code and Technical Elements](#code-and-technical-elements)
  - [Inline Code](#inline-code)
  - [Code Blocks](#code-blocks)
  - [UI Elements](#ui-elements)
- [Abbreviations and Acronyms](#abbreviations-and-acronyms)
- [Images and Alt Text](#images-and-alt-text)

---

## General Principle

Formatting is not decoration — it is navigation. Good formatting helps readers find what they need, understand the hierarchy of information, and scan efficiently. Be consistent. Inconsistent formatting erodes trust.

---

## Headings

### Hierarchy

Use headings to create a clear information hierarchy. Do not skip levels.

- **H1** (`#`): Page or document title. One per document.
- **H2** (`##`): Major sections.
- **H3** (`###`): Subsections within an H2.
- **H4** (`####`): Sub-subsections. If you need H5 or beyond, consider restructuring.

### Capitalization

Use **sentence case** for all headings: capitalize the first word and proper nouns only.

- **Correct**: "How to configure your workspace"
- **Incorrect**: "How To Configure Your Workspace"
- **Incorrect**: "HOW TO CONFIGURE YOUR WORKSPACE"

### Headings Should Be Descriptive

A heading should tell the reader what the section contains. Favor specificity over cleverness.

- **Good**: "Setting up two-factor authentication"
- **Weak**: "Security" (too vague)
- **Bad**: "Lock it down!" (cute but unhelpful for scanning)

### Heading Formatting Rules

- Do not end headings with periods.
- Do not use headings as lead-in sentences for the paragraph that follows.
- Do not put links in headings unless the heading itself is a navigation element.
- Keep headings under 8 words when possible.

---

## Lists

### Bullet Lists

Use bullet lists for unordered items — things where sequence doesn't matter.

**Formatting rules for bullet lists:**

- Begin each item with a capital letter.
- Use parallel grammatical structure across all items (all noun phrases, all verb phrases, all sentences — pick one and stick with it).
- If items are full sentences, end with periods.
- If items are fragments or short phrases, omit periods.
- Do not mix sentences and fragments in the same list.

**Good (parallel fragments):**

- Faster onboarding
- Lower churn
- Higher NPS scores

**Good (parallel sentences):**

- The dashboard loads 40% faster than before.
- Users can now export reports in three formats.
- Admin controls are available on all plans.

**Bad (mixed structure):**

- Faster onboarding
- We reduced churn by 15%.
- Higher NPS

### Numbered Lists

Use numbered lists only when order matters — steps in a process, ranked items, or sequential instructions.

1. Open the Settings panel.
2. Navigate to Security > Authentication.
3. Toggle "Two-Factor Authentication" to On.
4. Follow the prompts to link your authenticator app.

Do not use numbered lists for unordered items simply because there happen to be a specific count of them.

### Nested Lists

Limit nesting to two levels. Three or more levels of nesting become unreadable. If you need deeper nesting, restructure the content — use headings, separate sections, or a different format.

---

## Numbers

### Spell Out vs. Digits

- Spell out **zero through nine**: "We interviewed eight candidates."
- Use digits for **10 and above**: "We interviewed 14 candidates."
- **Never start a sentence with a digit**. Spell out the number or restructure: "Fourteen candidates were interviewed" or "We interviewed 14 candidates."

### Consistency Within a Sentence

If a sentence mixes numbers below and above 10, use digits for all to maintain consistency:

- **Consistent**: "We have 6 engineers, 3 designers, and 12 product managers."
- **Inconsistent**: "We have six engineers, three designers, and 12 product managers."

### Large Numbers

- Use commas for thousands: 1,000 / 10,000 / 1,000,000.
- For millions and above, use a combination: "2.4 million" or "$3.1 billion."
- Be precise when precision matters: "$3,127,845."
- Round when precision doesn't matter: "about 3 million users" not "about 3,127,845 users."

### Percentages

- Use the % symbol with digits: "15%" not "15 percent."
- Spell out when using words: "fifteen percent" (but prefer digits: "15%").
- Do not write "15 %" (no space before the symbol in American English).

### Money

- Use the \$ symbol before the number: \$50, \$1,200, \$4.5 million.
- For non-USD currencies, spell out or use the ISO code on first use: "€50 (euros)" or "The price is EUR 50."
- Do not use ".00" for whole dollar amounts unless in a table or financial context: "\$50" not "\$50.00."

### Dates

- **Format**: Month Day, Year — "January 15, 2025."
- **In running text**: "on January 15" or "on January 15, 2025."
- **Abbreviated in tables/UI**: "Jan 15, 2025" — abbreviate months to three letters (Jan, Feb, Mar, Apr, May, Jun, Jul, Aug, Sep, Oct, Nov, Dec).
- **Do not use**: "1/15/2025" or "15/1/2025" in prose (ambiguous). These formats are acceptable only in code, logs, or dense data tables where space is constrained.
- **Decades**: "the 1990s" not "the 1990's" or "the nineties."
- **Centuries**: "the 21st century" (lowercase, no hyphen unless used as a modifier: "21st-century technology").

### Time

- Use am/pm (lowercase, no periods): "9 am," "2:30 pm."
- Use "noon" and "midnight" instead of "12 pm" and "12 am."
- Specify time zones when the audience is distributed: "2 pm ET" or "2 pm Eastern."

### Phone Numbers

- US format: (555) 123-4567 or 555-123-4567.
- International: +1 555-123-4567.

### Ranges

- Use an en dash without spaces: "10–15 users," "\$50–\$100," "2020–2024."
- Do not use "from 10–15" — either "from 10 to 15" or "10–15."
- Do not use "between 10–15" — either "between 10 and 15" or "10–15."

---

## Emphasis

### Bold

Use **bold** for:

- Important terms on first use
- Key takeaways or critical information
- UI element names in instructions: "Click **Save**."

Do not bold entire sentences or paragraphs. If everything is emphasized, nothing is.

### Italics

Use *italics* for:

- Titles of books, reports, and long-form publications
- Foreign words not yet adopted into English
- Words used as words: "The word *comprise* is frequently misused."
- Gentle emphasis (less forceful than bold)

### Underlining

Do not use underlining for emphasis. On screens, underlined text signals a hyperlink.

### ALL CAPS

Do not use ALL CAPS for emphasis. In digital text, it reads as shouting. Exceptions: acronyms (API, URL) and rare uses in marketing where the design system calls for it.

---

## Links

### Link Text

Links should be descriptive. The link text should tell the reader where the link leads.

- **Good**: "See the [API authentication guide](link) for details."
- **Bad**: "See [here](link) for details." ("Here" tells the reader nothing.)
- **Bad**: "[Click here](link) to read the guide." (Assumes clicking; not accessible.)
- **Bad**: Raw URLs in prose: "See https://docs.example.com/auth." (Acceptable only in technical references or code.)

### Link Placement

Place links at natural pause points in a sentence — typically at the end of a clause or sentence. Avoid embedding links in the middle of a critical instruction.

---

## Tables

Use tables for structured, comparative, or tabular data. Do not use tables for content that would read better as a list or as prose.

### Table Guidelines

- Every table must have a header row.
- Keep cell content concise — fragments and short phrases are better than sentences.
- Align numbers to the right for easy comparison.
- Use consistent formatting within each column.
- If a table exceeds 5–6 columns, consider splitting it or using a different format.

---

## Code and Technical Elements

### Inline Code

Use backtick formatting (`` ` ``) for:

- Code elements: `function`, `className`, `onClick`
- File names: `config.yaml`, `index.js`
- Terminal commands: `npm install`
- Variable values: `true`, `null`, `200`

### Code Blocks

Use fenced code blocks with language identifiers for multi-line code:

```javascript
const user = await getUser(id);
if (!user) {
  throw new NotFoundError("User not found");
}
```

Always specify the language for syntax highlighting. If the language isn't applicable, use `text` or `plaintext`.

### UI Elements

When referring to UI elements in instructions, bold the element name:

- "Click **Settings**."
- "Toggle **Dark Mode** to on."
- "Select **Export as CSV** from the dropdown."

Use the exact text that appears in the UI, including capitalization.

---

## Abbreviations and Acronyms

See also the Acronyms section in `03-word-choice.md`.

- Spell out on first use; use the abbreviation thereafter.
- Do not use periods in most abbreviations: "US" not "U.S.," "CEO" not "C.E.O."
- Exception: "a.m." and "p.m." are acceptable, but we prefer "am" and "pm" without periods.
- Do not use "e.g." and "i.e." in running prose — write "for example" and "that is." In parenthetical notes and tables, "e.g." and "i.e." are acceptable.

---

## Images and Alt Text

When including images:

- Every image must have descriptive alt text for accessibility.
- Alt text should describe the content and purpose of the image, not just "image" or "screenshot."
- **Good**: "Bar chart showing monthly active users from January to June 2025, rising from 12,000 to 28,000."
- **Bad**: "Chart" or "screenshot."

---

## Change Log

| Date       | Version | Author              | Change  |
| :--------- | :------ | :------------------ | :------ |
| 2026-12-28 | 1.0     | Mark Stega & Claude | **Moved here from Chameleon's documentation**, with what was only Chameleon's left there |
