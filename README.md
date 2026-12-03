# PITT

**The pitfall pool your coding agents share.**

Strong models don't need step-by-step guardrails anymore. What they still lack is what no model
was trained on: the traps of *your* platform, *your* vertical, *your* toolchain. PITT keeps that
experience in plain markdown + git, and every agent you use — Claude Code, Codex, Qoder,
DeepSeek Harness — reads the same pool.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**English** · [简体中文](./README.zh-CN.md)

```
> I'm building an iOS notes app. UI tests on my iPhone keep failing with
> "Timed out while enabling automation mode". Is the phone locked?

🕳️ PITT lookup · pitt-ios › devices & UI automation
- why: task start (no domain for notes apps, so the platform layer)

🧾 PITT hit
- [ios-xcuitest-automation-timeout] UI automation on a real iPhone won't start … → now: exact match
- evidence: device · real-device XCUITest, any iOS app · 4 times
- fit: same real-device XCUITest · different nothing material → apply

It's not a locked screen. xcodebuild was started without DYLD_LIBRARY_PATH, so the
test runner authenticates under its own identity instead of Xcode's …
```

That pit was learned in a keyboard project, in another repository, with another agent.
The notes app got it for free.

## Why not just vibe code

### 1. Experience follows the domain, not the repo
- **Vibe coding:** what one repo learned stays in that repo's notes; the next repo starts blind.
- **PITT:** one pool per domain. Every repo in the same vertical reads it on day one.

### 2. Switch agents, keep the memory
- **Vibe coding:** each tool has its own memory format; change tools and the lessons are gone.
- **PITT:** the same markdown is linked into Claude Code, Codex, Qoder and DeepSeek Harness.

### 3. Horizontal and vertical
- **Vibe coding:** an iOS lesson filed under one app never reaches the next iOS app.
- **PITT:** domains form a graph (`your-app ⇢ ios-keyboard ⇢ ios`). A lesson that comes back in a
  second domain moves up to the parent they share.

### 4. Reading, not retrieval
- **Vibe coding:** a vector store guesses what's relevant and injects it every turn.
- **PITT:** the agent reads a short catalog and picks the lines itself. No index, no embeddings;
  every pit is a file you can open and edit.

### 5. You can see it work
- **Vibe coding:** you never know whether memory was used.
- **PITT:** 🕳️ lookup, 🧾 hit, 📝 record and ⬆️ promote receipts appear right in the chat.

### 6. Trust is earned
- **Vibe coding:** one remark becomes a rule forever.
- **PITT:** a new pit is a clue. It becomes a rule when it happens again or a real device proves
  it; once it's fixed in code or lint, it shrinks to a pointer.

## Install

Requires Node 18+. No dependencies.

```bash
npx pitt-kit init     # creates ~/.pitt, a private git repo (override with PITT_HOME)
npx pitt-kit new my-domain --desc "What this vertical is about" --topics "build,layout,release"
npx pitt-kit link     # finds the agents on this machine and wires them up
```

Or `npm i -g pitt-kit` and use `pitt …`. Use `pitt init --lang zh` for Chinese catalogs and receipts.

`pitt link` makes three marked, reversible changes per agent:

1. symlinks one skill, `pitt`, into the agent's skills folder. However many domains you have, the
   agent sees one skill; domains are listed inside it (`--pin <domain>` mounts one as its own skill
   when you want a slash command);
2. adds a short entry rule between `<!-- pitt:begin -->` and `<!-- pitt:end -->` in the agent's
   global instructions (`CLAUDE.md`, `AGENTS.md`);
3. adds one prompt hook that prints a one-line nudge when you say things like "again",
   "still broken" or "I told you". It never injects pool content.

`pitt unlink` removes exactly those.

| Agent | Status |
| --- | --- |
| Claude Code | verified: skills, entry rule, hook, replayed real prompts |
| DeepSeek Harness | verified on 0.2.x through its Claude Code hook bridge; restart the instance after linking |
| Codex CLI | verified: skill and entry rule (real prompt, lookup + hit); approve the new hook once in Codex before it runs |
| Qoder CLI | supported: skill, entry rule and hook at Qoder's documented paths |
| Qoder CN app | verified: skill and entry rule (lookup observed in a new chat); linked without the hook |
| Anything that loads Agent Skills | link `~/.pitt/runtime/core/pitt` into its skills folder by hand |

Details: [adapters/README.md](adapters/README.md).

### Try it with the example

```bash
git clone https://github.com/plyflai/pitt.git
cp -R pitt/examples/pitt-ios ~/.pitt/domains/
pitt reindex && pitt link
```

Open a new chat anywhere and ask about a failing UI test on a real iPhone.

## Day to day

You don't run PITT by hand. The protocol tells the agent when to look and when to write:

| When | The agent |
| --- | --- |
| starting work in a domain, switching topic, failing twice, you say "again", before saying "done" | reads the catalog, prints `🕳️ lookup` and `🧾 hit` or `miss` |
| you correct it, a fix lands after two failures, a real device or screenshot confirms a fix | `pitt add` → `📝 recorded` |
| the same pit shows up again | `pitt seen` → at the second sighting `⬆️ clue → rule` |
| a pit was hit from a domain that doesn't build on it | `⤴️ liftable` → `pitt lift` moves it up |
| a hit looked right but its premises didn't match | `🔀 distinguished` → `pitt distinguish` writes "not for …" next to it |
| the fix now lives in an engine, lint or test | `pitt mechanize` → the catalog keeps a pointer |
| a proven pit holds for every task in the project, or in every project | `🧭` asks you first; on yes, `pitt adopt` writes one line into the project's or the hosts' `AGENTS.md` |

To record something yourself, just say it: "remember this in PITT", or correct the agent the way you
normally would. A chat that started before `pitt link` won't look on its own; tell it once:
"check pitt-ios first, then follow the PITT protocol".

Feedback about how agents behave ("stop asking me to confirm") does not belong here; put it in your
agent's global instructions.

## How it works

```
pitt/SKILL.md                      the one skill hosts load: lookup steps + domain table
                                   (generated; past 40 domains it splits into index/<group>.md)
~/.pitt/domains/pitt-ios/
├── SKILL.md          router: one row per topic, "come here when …"
├── topics/device.md  catalog: one line per pit — when it bites (scene + symptom)
└── pits/<id>.md      the pit: symptom · root cause · fix · don't
```

A lookup reads the domain table, the router (about 2 KB), one or two topic catalogs, and only the
1–3 pits that match. Each layer is generated by `pitt reindex`, so adding the 801st pit or the 50th
domain never makes the always-loaded part bigger than one skill description. The catalog line is written the way people describe the problem when they hit it — the
user's own words plus the technical term — and never contains the fix. When someone describes a
known pit in new words, `pitt seen --said` adds them, so recall improves with use.

A pit:

```markdown
---
id: ios-xcuitest-cert-untrusted
topic: devices & UI automation
line: UI tests on a real iPhone fail with 'Developer App Certificate is not trusted' while the main app opens fine
status: rule            # clue | rule | mechanized | archived
evidence: device        # guess | lab | device
applies: real-device XCUITest, any iOS app
seen: 2
said: [the test app won't launch on my phone]
sources: [claude:1a2b3c4d]
---
## Symptom
## Root cause
## Fix
## Don't
```

Evidence is never rounded up: a correction the agent did not reproduce is `guess`. Rules come from
recurrence or a real device, not from one confident sentence.

Same word is not same thing. `applies` is required and holds the **material premises** — what the
object is, which layer it lives in, how it is sized or run, platform and version. Every hit prints a
`fit:` line comparing those premises with the current case; if anything material differs, the pit
is used as an analogy only, never as a rule. When a pit turns out not to fit something it looked
like, `pitt distinguish` records `not_for` so the next agent sees the boundary in the catalog.

## Horizontal and vertical: the domain graph

Experience lives at different widths. "UI automation on a real iPhone times out" bites every iOS
app; "a keyboard extension crashes past ~77 MB" bites every iOS keyboard; "the skin's candidate bar
ignores dark mode" bites one product. So domains form a graph:

```
pitt-ime-skin   ⇢ pitt-ios-keyboard ⇢ pitt-ios
pitt-my-ime     ⇢ pitt-ios-keyboard
pitt-my-backend ⇢ pitt-node
```

- `"uses"` in `pitt.json` declares upstream domains. Every router gets an **Upstream** table, two
  levels deep, so a lookup in a product also reaches its platform layers. The nearer layer wins.
- New pits always go into the current, narrowest domain. Width comes from recurrence:
  `pitt seen <home> <id> --from <current>` notices the pit was hit from a domain that doesn't build
  on its home and prints `⤴️ liftable → <shared upstream>`. `pitt lift` moves it there, keeps a
  redirect for the old id, and connects the domains to that upstream.
- Upstream domains are created the first time something needs lifting. No empty platform shelves
  waiting to be filled. A domain for one repo or one machine is fine as a leaf.

## Commands

```
pitt init [--lang en|zh]
pitt new <domain> --desc "..." [--topics "a,b"] [--uses "ios,android"]
pitt uses <domain> [a,b]                show / set what a domain builds on
pitt link [--host claude,codex,qoder,qoder-cn,dsh] [--no-hooks] [--dsh-home dir]
          [--pin a,b] [--unpin a,b]     also mount a domain as its own skill
pitt unlink [--host ...]
pitt add <domain> --topic T --line "scene + symptom" --applies "material premises"
         [--id] [--evidence guess|lab|device] [--said "user words"]... [--source host:session]... [--body-file f]
pitt seen <domain> <id> [--from <current domain>] [--said] [--source] [--evidence]
pitt lift <domain> <id> --to <upstream> [--topic T] [--also <domain>]
pitt distinguish <domain> <id> --not-for "..." [--see <sibling>]
pitt mechanize <domain> <id> --where "lint.py:rule"
pitt adopt <domain> <id> --to project|hosts --rule "..."   only after you said yes
pitt adopt <domain> <id> --declined                        never offer this pit again
pitt archive <domain> <id> --why "..."
pitt reindex [domain] · pitt status · pitt doctor
pitt harvest [dir...]                   list legacy notes (.autodev, CLAUDE.md, memory …) to migrate
```

## Sharing a pool

`~/.pitt` is a plain git repo and every change is a commit. Push it to a private remote to share it
across machines or with a team. Domains are just folders, so a single domain can also be published
as a public skill — that's what [examples/pitt-ios](examples/pitt-ios) is.

## Works with dsh-auto-dev

[dsh-auto-dev](https://github.com/plyflai/dsh-auto-dev) keeps a per-project incident log and won't
hand over a fix until the lesson is written down. When PITT is installed, a lesson that other
projects in the same domain would also hit can go to `pitt add` instead, and that counts too: the
project keeps its own story, the domain keeps the pitfall.

## Design notes

- **No vector store.** Development lessons are few (tens to low hundreds per domain) and costly to
  get wrong. A model reading a well-written catalog beats similarity search, and you can audit it.
- **Hooks only nudge.** Injecting retrieved text every turn is expensive and often off-target. The
  model decides what to read; the hook only makes the "we've been here before" moment hard to skip.
- **Fail-open.** If PITT is broken or missing, the hook prints nothing and the agent works as usual.
- **Borrowed from EverMind / EverOS:** markdown as the source of truth, thin host adapters,
  progressive disclosure, promote only what recurs.

## License

MIT
