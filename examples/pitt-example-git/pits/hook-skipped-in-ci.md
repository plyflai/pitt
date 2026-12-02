---
id: hook-skipped-in-ci
topic: hooks & CI
line: Lint passes locally but CI fails on formatting; local pre-commit hook never ran
status: clue
evidence: guess
applies: repos using husky / pre-commit
seen: 1
---
## Symptom
CI formatting job fails on files you just committed.

## Root cause
Hooks were not installed in this clone (`core.hooksPath` unset or `npm install` skipped).

## Fix
Run the project's hook install step; check `git config core.hooksPath`.

## Don't
Don't commit with `--no-verify` to make it go away.
