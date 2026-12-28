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

# Style Guide — Sentence and Paragraph Structure

## Table of Contents

- [General Principle](#general-principle)
- [Sentence Length](#sentence-length)
  - [The Rule of Rhythm](#the-rule-of-rhythm)
  - [Short Sentences for Impact](#short-sentences-for-impact)
  - [Long Sentences for Nuance](#long-sentences-for-nuance)
  - [Sentence Length Diagnostics](#sentence-length-diagnostics)
- [Sentence Construction](#sentence-construction)
  - [Lead with the Main Point](#lead-with-the-main-point)
  - [Front-load for Scannability](#front-load-for-scannability)
  - [One Idea per Sentence](#one-idea-per-sentence)
  - [Active Over Passive](#active-over-passive)
  - [Avoid Nominalization](#avoid-nominalization)
  - [Avoid Expletive Constructions](#avoid-expletive-constructions)
- [Paragraph Structure](#paragraph-structure)
  - [One Idea per Paragraph](#one-idea-per-paragraph)
  - [Paragraph Length](#paragraph-length)
  - [Topic Sentences](#topic-sentences)
  - [Transitions Between Paragraphs](#transitions-between-paragraphs)
- [Flow and Rhythm](#flow-and-rhythm)
  - [The Known-to-New Principle](#the-known-to-new-principle)
  - [End on Strength](#end-on-strength)
  - [Avoid Chains of Prepositional Phrases](#avoid-chains-of-prepositional-phrases)
- [Lists Within Prose](#lists-within-prose)

---

## General Principle

Good writing is built from clear sentences assembled into purposeful paragraphs. Every sentence should do exactly one job. Every paragraph should develop exactly one idea.

---

## Sentence Length

### The Rule of Rhythm

Vary sentence length. A string of long sentences is exhausting. A string of short sentences is choppy. Mix them.

**Aim for an average of 15–20 words per sentence.** This is an average, not a target for each sentence. Some sentences should be 5 words. Some can stretch to 35. But if your average consistently exceeds 25, your prose will be hard to read.

### Short Sentences for Impact

Short sentences punch. Use them for:

- **Key claims**: "Revenue doubled."
- **Transitions**: "That changed in March."
- **Emphasis after a long sentence**: "The project involved coordinating sixteen teams across four time zones, integrating three legacy systems, and migrating twelve years of customer data — all while maintaining 99.9% uptime. It almost worked."

### Long Sentences for Nuance

Longer sentences are useful when you need to:

- Show cause and effect
- Present a condition and its consequence
- Stack parallel items

But long sentences must be **well-structured**. Break them with punctuation (commas, colons, semicolons, parentheses). If a long sentence requires re-reading, it is too long or poorly punctuated.

### Sentence Length Diagnostics

If a sentence exceeds 35 words, ask:

1. Does it contain more than one idea? → Split it.
2. Is it front-loaded with subordinate clauses? → Move the main clause to the front.
3. Can any phrases be cut? → Cut them.

---

## Sentence Construction

### Lead with the Main Point

Put the most important information first. Don't bury the lead.

- **Weak**: "After six months of research, three rounds of user testing, and extensive consultation with the engineering team, we decided to sunset the legacy dashboard."
- **Strong**: "We're sunsetting the legacy dashboard. The decision followed six months of research and three rounds of user testing."

### Front-load for Scannability

Many readers scan. The first few words of each sentence should signal what the sentence is about.

- **Scannable**: "Performance improved 40% after the migration."
- **Not scannable**: "After the migration was completed and the new infrastructure was fully deployed, we observed that performance improved by approximately 40%."

### One Idea per Sentence

If a sentence contains "and" connecting two independent thoughts, consider splitting:

- **Overloaded**: "We launched the new pricing page on Monday and customer support tickets about pricing dropped by 60% and we also saw a 15% increase in conversions."
- **Better**: "We launched the new pricing page on Monday. Pricing-related support tickets dropped 60%. Conversions rose 15%."

### Active Over Passive

See also the Core Principles in `00-overview.md`.

Active sentences are shorter, clearer, and more direct:

- **Active**: "The team fixed the bug in two hours."
- **Passive**: "The bug was fixed by the team in two hours."

Reserve passive for when:

- The actor is unknown: "The server was compromised overnight."
- The object matters more than the actor: "The policy was approved unanimously."
- You're deliberately de-emphasizing the actor (but be honest about why).

### Avoid Nominalization

Nominalization turns verbs into nouns, making sentences longer and weaker:

| Nominalized (avoid) | Verbal (prefer) |
|:---|:---|
| "We made a decision to..." | "We decided to..." |
| "The implementation of the feature..." | "Implementing the feature..." or "We implemented..." |
| "There was an improvement in..." | "... improved" |
| "We performed an analysis of..." | "We analyzed..." |
| "The company made an acquisition of..." | "The company acquired..." |
| "They gave consideration to..." | "They considered..." |

### Avoid Expletive Constructions

"There is," "there are," "it is" (when "it" has no referent) are weak sentence starters. They delay the real subject:

- **Weak**: "There are three reasons we should switch providers."
- **Strong**: "Three reasons justify switching providers."
- **Weak**: "It is clear that the project is behind schedule."
- **Strong**: "The project is clearly behind schedule."

These constructions are not banned — sometimes they're the most natural phrasing. But treat them as a signal to check whether the sentence can be tightened.

---

## Paragraph Structure

### One Idea per Paragraph

Each paragraph should develop a single point or thought. When you move to a new idea, start a new paragraph.

### Paragraph Length

Aim for **2–5 sentences** per paragraph in most contexts. Online readers (and AI systems processing chunks) handle short paragraphs better than long ones.

- Single-sentence paragraphs are powerful for emphasis but lose impact if overused.
- Paragraphs exceeding 6–7 sentences should be examined for opportunities to split.

### Topic Sentences

Begin each paragraph with a sentence that states or implies the paragraph's main point. The remaining sentences should support, elaborate, or provide evidence for that point.

- **Good**: "Customer retention improved across all segments. Mid-market accounts saw the largest gains, with churn dropping from 8% to 3.2%. Enterprise retention held steady at 97%. Even our smallest accounts — historically volatile — showed a 2-point improvement."
- **Weak**: "In Q3, we noticed some changes. There were improvements. Mid-market accounts did better. Enterprise accounts stayed the same. Small accounts also improved a bit." (No clear topic sentence. Vague throughout.)

### Transitions Between Paragraphs

Connect paragraphs with logical transitions. The reader should never wonder "why am I reading this now?"

**Explicit transitions** — use at the **start of the new paragraph** when the logical connection isn't obvious from context alone:

- "But this approach had a cost." (opens a paragraph that introduces a downside)
- "The data told a different story." (opens a paragraph that contradicts the preceding one)
- "That explains the 'what.' Here's the 'why.'" (opens a paragraph that shifts from description to explanation)

**Implicit transitions** — use when the connection between paragraphs is already clear, so no explicit signal is needed. Create this connection by structuring the **end of one paragraph** and the **start of the next** as a natural pair:

- End a paragraph with a question; begin the next with the answer.
- End with a claim; begin the next with the evidence.
- End with a problem; begin the next with the solution.

**Avoid mechanical transitional phrases** ("Furthermore," "Moreover," "Additionally") at the start of paragraphs when a simple "And," "But," or "So" will do. These stock connectors add bulk without adding meaning.

---

## Flow and Rhythm

### The Known-to-New Principle

Each sentence should begin with something the reader already knows (from the previous sentence or shared context) and end with the new information. This creates a natural forward flow.

- **Good flow**: "We redesigned the onboarding flow in January. The new design cut time-to-value from 14 days to 3. That improvement drove a 22% increase in trial conversions."
- **Choppy**: "Trial conversions increased 22%. The onboarding redesign launched in January. Time-to-value dropped from 14 days to 3."

### End on Strength

The last word or phrase of a sentence carries disproportionate emphasis. Place the most important or surprising element there.

- **Strong ending**: "In three months, the team shipped what others said would take a year."
- **Weak ending**: "The team shipped what others said would take a year in three months."

### Avoid Chains of Prepositional Phrases

Stacking prepositional phrases creates dense, hard-to-parse sentences:

- **Heavy**: "The review of the performance of the system in the context of the migration to the new infrastructure..."
- **Better**: "We reviewed how the system performed during the infrastructure migration."

If you see three or more prepositional phrases in a row, restructure.

---

## Lists Within Prose

When a sentence contains three or more items, consider whether a bullet list would be clearer. If each item is more than a few words, a list is almost always better.

**Prose is fine for short items**:

- "We prioritized speed, reliability, and usability."

**A list is better for longer items**:

Instead of: "Our goals for Q4 are to reduce onboarding time by 50%, to launch the self-serve analytics dashboard, to integrate with three new payment providers, and to hire two additional support engineers."

Write:

Our goals for Q4:

- Reduce onboarding time by 50%
- Launch the self-serve analytics dashboard
- Integrate with three new payment providers
- Hire two additional support engineers

---

## Change Log

| Date       | Version | Author              | Change  |
| :--------- | :------ | :------------------ | :------ |
| 2026-12-28 | 1.0     | Mark Stega & Claude | **Moved here from Chameleon's documentation**, with what was only Chameleon's left there |
