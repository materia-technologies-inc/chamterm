# Is the finding true?

The other rules check how an issue is filed. This one checks whether the defect is real. In an audit of 98 closed issues
in one Materia repository, 30 of 124 candidate findings were false. Each came from a reviewer that had read the code, and
each would have passed the triage, the duplicate search and the dry run.

## The bar

1. **A concrete failure:** these inputs or this state, giving this wrong output, crash, or broken rule. "This looks
   fragile" is not one.
2. **The current code, read by you.** Not the diff, not a report, not another agent's summary.
3. **The rule, if it cites one.** Open the document and check that it says so. If it does not, the finding is a preference:
   say that, or drop it.
4. **Something new.** A finding about a fix is a defect in the fix, not the first issue described again.

## How a finding is false

| Kind | What it looks like |
| :--- | :----------------- |
| Restatement | Describes the first symptom as if it were a new defect |
| Invented rule | Faults something the repository does not require |
| Misread code | Misses a guard or an early return, or blames the wrong function |

## Findings from agents

Reproduce the finding yourself, with a failing test or a command, whenever you can. When you cannot, and the person has
agreed to the cost of more agents, have three of them try to refute it, each with a different question, and keep it only
if at least two answered and most failed to refute it:

- **Correctness:** is the claim true, or was the code misread?
- **Reproduction:** can it happen in the code as it is today?
- **Standards:** does the rule it cites say that? Is it a restatement?

The third question refuted the most in that audit, so three agents asked the same thing are not a substitute.
