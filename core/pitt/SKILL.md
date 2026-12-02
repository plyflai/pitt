---
name: pitt
description: PITT protocol — how to look up and record hard-won project/domain experience (pitfalls, key paths, vertical knowledge) stored in pitt-* skills. Use at task start in a domain that has a pitt-* skill, when switching topic, when stuck (second failure on the same problem, or the user says "again / still / I already told you / 又 / 还是 / 我说过了"), before declaring delivery, and whenever the user corrects you or a fix is verified.
---

# PITT protocol

PITT is a shared experience pool. Each `pitt-<domain>` skill is one domain
(for example `pitt-android-release`). Its SKILL.md is only a **router**: one row
per topic pointing at `topics/<slug>.md`. Each topic file is the **catalog** —
one line per pit. Bodies live in `pits/<id>.md`. You decide relevance by
reading — there is no search engine. Trust your own development ability; PITT
only carries what a strong model still cannot know: vertical facts, past
traps, the project's critical paths.

Reply in the user's language. Keep the emoji headers below exactly as shown;
they are how the user sees PITT working.

## 1. Look up

When: task start in a known domain · topic switch · stuck (same problem fails a
second time, or the user signals repetition) · before saying "done".

1. Open the matching `pitt-<domain>/SKILL.md` (several if the work spans domains)
   and pick 1–2 topics from its router table.
2. Open those `topics/<slug>.md` files. Pick the lines whose *scene + symptom*
   resemble the current situation — judge by meaning, not keywords.
3. Open `pits/<id>.md` only for the lines you picked (usually 1–3).
4. If the router has an **上游经验 / Upstream** table and the problem sits at
   platform / toolchain / device level, repeat steps 1–3 on those routers
   (they are listed up to two levels; nothing further). With no vertical domain
   for the task at all (a brand-new iOS app), go straight to the closest
   platform domain.
5. Print a receipt **before** acting on it:

```
🕳️ PITT 查找 · pitt-<domain> › <topic>
- 原因: <why now: 开工 / 转主题 / 卡住 / 交付前 / 用户说"又">
- 也查了: pitt-<upstream> › <topic>      (only when you did)

🧾 PITT 命中
- [<id>] <catalog line> → 本次: <how it applies right now>
- 证据: <真机|实验室|推测> · <适用范围> · <seen> 次
```

If nothing fits:

```
🕳️ PITT 未命中 · pitt-<domain> › <topic>
- 已看: <topics you read>
```

A `规则` (rule) line is binding unless the user overrides it. A `线索` (clue)
line is a hint: try it, verify it.

## 2. Record

When: the user corrects you · you fixed something after ≥2 failed attempts ·
a fix is accepted by real device / screenshot / user · end of a long task.

Record only what a future agent could not derive from the code or general
knowledge. Behaviour feedback about agents ("don't stop so often") does not
belong here — it goes to the host's global instructions.

Prefer the CLI (it keeps the catalog in sync and commits):

```
pitt add <domain> --topic <topic> --line "<scene + symptom, in user words + terms>" \
  --evidence guess|lab|device --applies "<scope>" --said "<user's exact words>" \
  --source <host>:<session-or-file> [--id <kebab-id>] --body-file <md>
pitt seen <pit's domain> <id> --from <current domain> --said "<user words>" --source <host>:<session>
```

New pits always go in the **current** (narrowest) domain — do not guess how
wide they apply. Width is decided by recurrence: when `pitt seen --from` reports
`⤴️ 可上提` (the pit was hit from a domain that does not build on its home),
run the `pitt lift` it prints. Lifting moves the pit to the common upstream,
leaves a redirect for the old id, and wires the domains to that upstream.

Evidence: `device` only when a real device / screenshot / production system
showed it in this session (yours or the user's explicit check); a correction you
have not reproduced is `guess`; a script or lab reproduction is `lab`. Do not
round up — promotion to `规则` should come from recurrence (`pitt seen`).

Without the CLI, write `pits/<id>.md` from the template below and run
`pitt reindex <domain>` later (or add the catalog line by hand).

The catalog line describes **when it bites**, never the fix:
good `iOS 按键背景图拉伸变形、边角发糊（[IMG] 九宫格不生效）`;
bad `设置 SCALE=1,1,1,1,1`. When the user names an existing pit in their own
words ("应该是 X 那个问题"), add those words with `pitt seen --said` so the next
lookup recognises them.

Receipts:

```
📝 PITT 记录 · 新线索 [<id>] · pitt-<domain> › <topic>
⬆️ PITT 晋升 · [<id>] 线索 → 规则（第 <n> 次）
⤴️ PITT 上提 · [<id>] pitt-<from> → pitt-<upstream>
```

## 3. Lifecycle

- New pit = `线索` (clue). It becomes `规则` (rule) when `seen ≥ 2` or
  `evidence: device`. The CLI promotes automatically.
- Once a pit is fixed for good inside an engine / lint / test, run
  `pitt mechanize <domain> <id> --where "<file or check>"`: the catalog keeps a
  one-line pointer and future agents trust the mechanism.
- Stale or wrong pits: `pitt archive <domain> <id> --why "..."`.
- Domains form a graph, not a tree. `pitt.json` `"uses": ["ios-keyboard"]`
  says what a domain builds on: platform → sub-platform → vertical → project
  (e.g. `pitt-ime-skin ⇢ pitt-ios-keyboard ⇢ pitt-ios`; `pitt-my-backend ⇢ pitt-node`).
  The nearer layer wins on conflict; mark a deliberate exception with
  `overrides: <domain>/<id>` in the pit.
- Upstream domains are born on demand (`pitt new ios --desc ...`) when the
  first pit needs lifting — never create empty platform shelves in advance.
- Two repos about the same vertical share one `pitt-<domain>`; a domain for
  one repo or one machine (`pitt-local`) is fine as a leaf of the graph.

## Pit file template

```markdown
---
id: aab-signing-mismatch
topic: build & signing
line: Play Console rejects the upload, "signed with the wrong key" after a CI change
status: clue            # clue | rule | mechanized | archived
evidence: device        # guess | lab | device
applies: Android, Play App Signing
seen: 1
said:
  - the upload got bounced again
sources:
  - claude:1a2b3c4d
---
## Symptom
## Root cause
## Fix
## Don't
```
