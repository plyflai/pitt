# devices & UI automation

One line = one pit: when it bites (scene + symptom). Pick lines by meaning, then open `../pits/<id>.md` for the fix. `rule` is binding, `clue` needs verification, `mechanized` is enforced in code/checks.

- [ios-xcuitest-automation-timeout] UI automation on a real iPhone won't start: 'Timed out while enabling automation mode', or the phone keeps asking for its passcode · rule · device · ×4
- [ios-xcuitest-cert-untrusted] UI tests on a real iPhone fail with 'Developer App Certificate is not trusted' while the main app opens fine · rule · device · ×2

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
