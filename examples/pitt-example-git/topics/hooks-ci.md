# hooks & CI

One line = one pit: when it bites (scene + symptom). Pick lines by meaning, then open `../pits/<id>.md` for the fix. `rule` is binding, `clue` needs verification, `mechanized` is enforced in code/checks.

- [hook-skipped-in-ci] Lint passes locally but CI fails on formatting; local pre-commit hook never ran · clue · guess

## Receipt (print before acting)

Multi-line, never squashed into one line:

```
🕳️ PITT lookup · pitt-<domain> › <topic>
- why: task start / topic switch / stuck / before done / user said "again"
- also: pitt-<upstream> › <topic> (when the problem sits at platform / toolchain level)

🧾 PITT hit
- [<id>] <catalog line> → now: <how it applies>
- evidence: <device|lab|guess> · <applies> · <N> times
```

Nothing fits: `🕳️ PITT miss · pitt-<domain> › <topic>` + `- looked at: <topics>`. When corrected / fixed / verified, record with `pitt add` (in the current domain) or `pitt seen <pit's domain> <id> --from <current domain>` and print `📝 PITT`; follow a `⤴️ liftable` hint.
