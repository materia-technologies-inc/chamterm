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

# Style Guide — Word Choice

## Table of Contents

- [General Principle](#general-principle)
- [Preferred Words and Phrasings](#preferred-words-and-phrasings)
- [Words and Phrases to Avoid](#words-and-phrases-to-avoid)
  - [Corporate Jargon](#corporate-jargon)
  - [Filler and Hedge Words](#filler-and-hedge-words)
  - [Overused Modifiers](#overused-modifiers)
- [A Repository's Own Names](#a-repositorys-own-names)
- [Jargon and Technical Terms](#jargon-and-technical-terms)
  - [When Jargon Is Acceptable](#when-jargon-is-acceptable)
  - [When Jargon Needs Explanation](#when-jargon-needs-explanation)
  - [Acronyms and Abbreviations](#acronyms-and-abbreviations)
- [Inclusive Language](#inclusive-language)
  - [Gender](#gender)
  - [Ability](#ability)
  - [Race and Ethnicity](#race-and-ethnicity)
  - [Technical Terminology](#technical-terminology)
- [Commonly Confused Words](#commonly-confused-words)
- [Clichés](#clichés)
  - [Common Clichés to Eliminate](#common-clichés-to-eliminate)

---

## General Principle

Choose the simplest word that conveys your precise meaning. Short, concrete, familiar words almost always beat long, abstract, fancy ones. But "simple" does not mean "dumbed down" — the right technical term, used precisely, is always better than a vague approximation.

---

## Preferred Words and Phrasings

When multiple words could work, prefer the one on the left:

| Prefer | Instead of |
|:---|:---|
| use | utilize, leverage, employ |
| buy | purchase, procure |
| help | facilitate, enable, empower |
| start | commence, initiate, kick off |
| end | terminate, conclude, finalize |
| get | obtain, acquire, secure |
| try | attempt, endeavor |
| need | require, necessitate |
| show | demonstrate, illustrate, showcase |
| about | approximately, in the region of, circa |
| improve | optimize, enhance, uplift |
| change | modify, alter, pivot |
| build | construct, architect (as verb) |
| give | provide, furnish |
| send | transmit, dispatch |
| ask | inquire, request |
| tell | inform, advise, notify |
| but | however — "but" is usually stronger, especially at the start of a sentence |
| so | therefore, consequently, accordingly |
| because | due to the fact that, owing to, in light of |
| if | in the event that, should it transpire that |
| now | at this point in time, currently, presently |
| before | prior to |
| after | subsequent to, following |
| enough | sufficient |
| many | a significant number of, numerous |
| most | the majority of |

This is not an absolute ban on the right-column words. "Obtain" is fine in legal contexts. "Demonstrate" works when you're literally showing a demo. Use judgment — but when in doubt, go short and plain.

---

## Words and Phrases to Avoid

### Corporate Jargon

These words are vague, overused, and almost always replaceable with something more specific:

| Avoid | Why | Use instead |
|:---|:---|:---|
| leverage (as verb) | Pretentious for "use" | use |
| synergy / synergize | Meaningless in most contexts | say what specifically results from the combination |
| align / alignment | Vague — align *what*, *how*? | agree, coordinate, match |
| bandwidth | Unless discussing networks | time, capacity, availability |
| circle back | Just say what you mean | follow up, revisit, discuss later |
| deep dive | Overused to the point of meaninglessness | detailed analysis, thorough review |
| ecosystem | Unless discussing biology or genuine platform ecosystems | system, network, set of tools |
| empower | Almost always filler | help, enable, give [someone] the tools to |
| holistic | Vague | comprehensive, complete, end-to-end |
| impactful | Not a real word in careful usage | effective, significant, influential |
| innovative | Show, don't tell — describe the innovation | [describe what's actually new] |
| lessons | Not standard English | lessons, findings, insights |
| move the needle | Cliché | improve [specific metric], make a measurable difference |
| paradigm shift | Almost never warranted | major change, fundamental change |
| scalable | Acceptable in technical contexts; jargon elsewhere | say what specifically scales and how |
| stakeholder | Acceptable in project management; jargon elsewhere | name the actual people or groups |
| thought leader | Self-congratulatory | expert, authority, specialist |
| value-add | Noun-ified jargon | benefit, advantage |
| world-class | Meaningless superlative | [describe the actual quality] |

### Filler and Hedge Words

Cut these unless they carry genuine meaning:

- **"Very," "really," "extremely," "incredibly"** — Find a stronger word instead. "Very tired" → "exhausted." "Really important" → "critical."
- **"Quite"** — In American English, this is a weakener that adds nothing. "Quite good" is less convincing than "good."
- **"In order to"** — Just use "to."
- **"Basically," "essentially," "fundamentally"** — Usually filler. If something is basic, essential, or fundamental, the sentence should make that clear without the adverb.
- **"It should be noted that," "It is worth mentioning that"** — Just state the thing.
- **"Going forward"** — Omit unless distinguishing from the past.
- **"At the end of the day"** — Cliché. Remove it.
- **"As a matter of fact," "In point of fact"** — Just state the fact.
- **"Needless to say"** — Then don't say it. (Or if you must, drop the preamble.)

### Overused Modifiers

- **"Robust"** — used to describe everything from APIs to coffee. Be specific about what makes something strong or reliable.
- **"Seamless"** — nothing is seamless. Say "smooth," "integrated," or describe the actual user experience.
- **"Best-in-class"** — according to whom? Provide evidence or drop it.
- **"Cutting-edge"** — describe the actual advancement.
- **"State-of-the-art"** — same as above.
- **"Next-generation"** — what specifically is new?

---

## A Repository's Own Names

A repository's own things have one name each, listed in that repository's own guide with the wrong names beside them. A term earns a row there the day someone gets it wrong twice.

Two names hold in every Materia repository:

| The name | Not | Why |
| :--- | :--- | :--- |
| **color** | The en-GB spelling, with _ou_ | Everything Materia writes is en-US. Text that another program parses keeps the spelling that program expects. |
| **lessons** | "learnings" | |

## Jargon and Technical Terms

### When Jargon Is Acceptable

Technical terms are fine when:

1. The audience is technical and expects them
2. The term is the most precise way to describe something
3. No simpler alternative exists without losing meaning

**Acceptable**: "The API returns a 429 status code when rate-limited." (Technical audience, precise meaning.)

**Not acceptable**: "We're leveraging a best-in-class, cloud-native, AI-powered solution to optimize your workflow." (Jargon soup.)

### When Jargon Needs Explanation

If you're writing for a mixed or non-technical audience, define technical terms on first use:

- "The API (application programming interface) — the system that lets different software talk to each other — handles authentication."
- Or use a parenthetical: "latency (the delay between request and response)."

After defining a term once, use it freely.

### Acronyms and Abbreviations

Spell out on first use, with the acronym in parentheses. Use the acronym thereafter.

- "We use a content delivery network (CDN) to serve assets. The CDN reduces latency by..."

Exceptions — do not spell out universally known acronyms:

- URL, API, HTML, CSS, PDF, CEO, CFO, ROI, FAQ, SaaS, AI, SEO, PR
- In writing for developers, also: WCAG, MCP, CSP, REPL, which they use daily

When in doubt about whether an acronym is "universally known," spell it out. It costs one clause and prevents confusion.

Do not create acronyms for terms used only once or twice. If you won't use the acronym again, don't introduce it.

---

## Inclusive Language

### Gender

- Use gender-neutral language by default.
- **Singular "they"** is standard: "Each user can customize their dashboard."
- Avoid "he or she," "his/her," and especially "he" as a generic pronoun.
- Use "team," "staff," or "people" instead of "manpower."
- "Chair" or "chairperson" rather than "chairman."
- "Firefighter" not "fireman." "Sales representative" not "salesman."

### Ability

- Avoid using disability as metaphor: "blind to the problem" → "unaware of the problem."
- "Accessible" rather than "handicapped-accessible."
- Describe what people can do, not what they can't, when relevant.

### Race and Ethnicity

- Capitalize "Black" and "White" when referring to racial groups.
- Avoid using race or ethnicity when it's not relevant to the point.
- Use the terms people use for themselves.

### Technical Terminology

- "Primary/replica" instead of "master/slave."
- "Allowlist/blocklist" instead of "whitelist/blacklist."
- "Main" branch instead of "master" branch.

---

## Commonly Confused Words

| Word | Meaning | Common confusion |
|:---|:---|:---|
| affect | verb: to influence | confused with "effect" |
| effect | noun: a result; verb: to bring about | confused with "affect" |
| complement | to complete or go well with | confused with "compliment" |
| compliment | to praise | confused with "complement" |
| compose | to make up (parts compose the whole) | confused with "comprise" |
| comprise | to consist of (the whole comprises parts) | "comprised of" is always wrong |
| discreet | careful, prudent | confused with "discrete" |
| discrete | separate, distinct | confused with "discreet" |
| ensure | to make certain | confused with "insure" |
| insure | to provide insurance | confused with "ensure" |
| farther | physical distance | confused with "further" |
| further | degree or extent | confused with "farther" |
| fewer | countable items | confused with "less" |
| less | uncountable quantities | confused with "fewer" |
| imply | to suggest (speaker implies) | confused with "infer" |
| infer | to deduce (listener infers) | confused with "imply" |
| lead | present tense verb; a metal | confused with "led" |
| led | past tense of "lead" | confused with "lead" |
| principal | main; head of a school | confused with "principle" |
| principle | a belief or rule | confused with "principal" |
| stationary | not moving | confused with "stationery" |
| stationery | writing materials | confused with "stationary" |

---

## Clichés

Avoid clichés. They are signs of lazy thinking. If a phrase comes to mind too easily, it has probably come to too many other minds before yours.

### Common Clichés to Eliminate

- "At the end of the day"
- "Move the needle"
- "Low-hanging fruit"
- "Think outside the box"
- "On the same page"
- "Take it to the next level"
- "Hit the ground running"
- "Game-changer"
- "Tip of the iceberg"
- "Perfect storm"
- "Elephant in the room"
- "Double-edged sword"
- "The fact of the matter is"
- "It goes without saying"
- "Pain point" (acceptable in product/UX contexts, overused elsewhere)

The antidote to a cliché is not a more creative metaphor — it is a specific, concrete statement. Instead of "we need to think outside the box," say what you actually mean: "We should consider approaches we haven't tried before, such as..."

---

## Change Log

| Date       | Version | Author              | Change  |
| :--------- | :------ | :------------------ | :------ |
| 2026-12-28 | 1.0     | Mark Stega & Claude | **Moved here from Chameleon's documentation**, with what was only Chameleon's left there |
