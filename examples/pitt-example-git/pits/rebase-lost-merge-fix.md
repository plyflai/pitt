---
id: rebase-lost-merge-fix
topic: rebase & history
line: After rebasing a long branch, a conflict fix made during an earlier merge silently disappears
status: rule
evidence: lab
applies: any repo that mixes merge and rebase
seen: 2
said:
  - my fix vanished after rebase
---
## Symptom
Tests that passed before the rebase fail; the diff shows old code back.

## Root cause
`git rebase` drops merge commits, so conflict resolutions that only lived in the merge commit are lost.

## Fix
`git rebase --rebase-merges`, or re-apply the resolution and enable `git rerere`.

## Don't
Don't "fix forward" without checking `git range-diff` first.
