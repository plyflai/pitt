# PITT protocol

PITT is a shared experience pool. Hosts load one skill, `pitt`; its SKILL.md is
generated and holds the **domain table**. Each domain is a folder
`domains/pitt-<domain>/` (for example `pitt-android-release`) whose SKILL.md is
only a **router**: one row per topic pointing at `topics/<slug>.md`. Each topic
file is the **catalog** — one line per pit. Bodies live in `pits/<id>.md`. You
decide relevance by reading — there is no search engine. Trust your own
development ability; PITT only carries what a strong model still cannot know:
vertical facts, past traps, the project's critical paths.

Reply in the user's language. Keep the emoji headers below exactly as shown;
they are how the user sees PITT working.

## 1. Look up

When: task start in a known domain · topic switch · stuck (same problem fails a
second time, or the user signals repetition) · before saying "done".

1. Pick the matching domain(s) from the `pitt` skill's domain table and open
   their router `pitt-<domain>/SKILL.md`; pick 1–2 topics from it.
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
- 证据: <真机|实验室|推测> · <坑文件 applies 字段原文> · 见过 <seen> 次
- 前提对照: 相同 <…> · 不同 <…> → 直接用 | 只当类比
```

The **前提对照 / fit** line is required for every hit. Compare the pit's
`applies` (and `not_for`, if any) with the current situation fact by fact: what
object, which layer it is drawn / built in, how it is scaled or run, platform and
version. Same word is not same thing — a "sticky header" rendered inside each
list cell and one pinned as an overlay above the list are different objects.
If any material premise differs or is unknown, write `只当类比 / analogy only`,
tell the user the pit came from a different setting, and verify before relying
on it. Only `直接用 / apply` makes a `规则` binding.

When you conclude a pit does **not** fit a situation it looked like, record the
distinction so the next agent sees it:

```
pitt distinguish <domain> <id> --not-for "<the differing situation>" [--see <sibling-id>]
```

If the new situation is itself a pitfall, `pitt add` it as a sibling and pass
`--see` so the two point at each other.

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

`--applies` is required. Write the **material premises** — the structural facts
the conclusion depends on — not a tag: what object, which layer / file it lives
in, how it is sized or run, platform and version. Good
`吸顶表头画在每个列表 cell 里，随 cell 一起布局；iPad 分屏拖动改宽`;
bad `iOS` or `表头`. Leave out pixel values and one-off numbers, or nothing will
ever match again. Write a body too (symptom · root cause · fix · don't); the CLI
warns when it is empty.

When a word in the domain names several different things (header, cache,
session…), put the distinguishing feature into the catalog line
(`cell 内吸顶表头`, not just `表头`).

The catalog line describes **when it bites**, never the fix:
good `Android 发布包装到手机上提示签名不一致、无法覆盖安装（Play 应用签名）`;
bad `用 Play Console 里的上传密钥重新签名`. When the user names an existing pit in their own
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
- Hosts see one skill however many domains exist. Past 40 domains, give each
  `pitt.json` a `"group"` (platform, industry, local…) and the domain table splits
  into `index/<group>.md`. `pitt link --pin <domain>` mounts a domain as its own
  skill too, for a slash command.
- Two repos about the same vertical share one `pitt-<domain>`; a domain for
  one repo or one machine (`pitt-local`) is fine as a leaf of the graph.

## 4. Scope check: is it a standing rule?

A few pits are so broad that looking them up is the wrong shape — they should be
in force on every task. Those belong in the project's `AGENTS.md` / `CLAUDE.md`,
or in every host's global instructions. PITT never moves them on its own: **you
judge, the user decides.**

When: the CLI prints `🧭` (a `规则` pit was hit again via `pitt seen`, or was
just lifted), or you record something the user phrased as an always/never rule.
Most `🧭` hints should be ignored — they mark the moment, not the verdict.

It qualifies only if **all** of these hold — when in doubt, it does not:

1. **Every task in the scope.** Project scope: any change in this repo could hit
   it. Host scope: any project on this machine / for this user could hit it. Not
   tied to a feature, file, screen, platform API or error message.
2. **One standing sentence.** It can be obeyed without reading the pit body:
   "always …" / "never …", at most two lines.
3. **Proven.** Status is `规则` (rule), not `线索` (clue).
4. **Stable.** Not a version-specific workaround or the fix for one symptom.
5. **Worth the cost.** Always-loaded text costs tokens on every turn; if it
   only matters in rare situations, it stays in PITT where lookup finds it.

Yes: "Heavy jobs on this machine run under `nice -n 15` with workers ≤ cores−4,
or the local proxy stalls" (host) · "In this repo run `node --test` with an
explicit file list, never a directory" (project).
No: "iOS real-device XCUITest needs `DYLD_LIBRARY_PATH`" (only on that task) ·
any layout, asset or error-message pit.

If it qualifies, ask — one pit per question, at a natural break, never in the
middle of a fix. Use the host's question UI when there is one:

```
🧭 PITT 规则候选 · [<id>]
- 规则: <the exact sentence to write>
- 写到: 项目 <path/AGENTS.md> | 所有宿主的全局说明
- 理由: <why it holds for every task in that scope>
```

Then, and only after a clear yes:

```
pitt adopt <domain> <id> --to project|hosts --rule "<sentence>"   # 📌 written
pitt adopt <domain> <id> --declined                               # user said no
```

`--to project` writes the repo's `AGENTS.md` (or its `CLAUDE.md` if that is what
exists); `--to hosts` writes every linked host's global file. Rules go in a
`<!-- pitt:rules:begin/end -->` block, each line tagged with its pit.
Host-wide adoption marks the pit `已固化`; project adoption keeps it live for the
domain's other repos. Never ask again about a pit with `adopt` set.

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
