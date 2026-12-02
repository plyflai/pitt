# rebase & history

One line = one pit: when it bites (scene + symptom). Pick lines by meaning, then open `../pits/<id>.md` for the fix. `rule` is binding, `clue` needs verification, `mechanized` is enforced in code/checks.

- [rebase-lost-merge-fix] After rebasing a long branch, a conflict fix made during an earlier merge silently disappears · rule · lab · ×2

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
