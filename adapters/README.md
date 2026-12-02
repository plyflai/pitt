# Host adapters

PITT content is host-neutral (Agent Skills folders + markdown). `pitt link` wires each host in three
places; everything it writes is marked and removed again by `pitt unlink`.

| host | skill `pitt` (symlink) | entry rule block | hook (UserPromptSubmit nudge) | status |
|---|---|---|---|---|
| Claude Code | `~/.claude/skills/` | `~/.claude/CLAUDE.md` | `~/.claude/settings.json` | verified |
| Codex CLI | `~/.codex/skills/` | `~/.codex/AGENTS.md` | `~/.codex/hooks.json` | verified (skill + entry rule); hook needs one-time trust in Codex |
| Qoder CLI | `~/.qoder/skills/` | `~/.qoder/AGENTS.md` | `~/.qoder/settings.json` | supported (Qoder's documented paths) |
| Qoder CN app | `~/.qoder-cn/skills/` | `~/.qoder-cn/AGENTS.md` | — (linked with `--no-hooks`) | verified (skill + entry rule) |
| DeepSeek Harness (DSH) | `$DSH_HOME/skills/` (default `~/.dsh`) | `$DSH_HOME/AGENTS.md` | `$DSH_HOME/cordis.patch.yml` mounts DSH's own Claude Code hook bridge on `~/.pitt/hosts/dsh-hooks.json` | verified on 0.2.x |
| anything else | link `~/.pitt/runtime/core/pitt` into its skills dir | paste `pitt` rule block into its global instructions | optional | manual |

The hook is a nudge, never a retrieval: it prints one sentence when the user's prompt signals a
repeated problem ("again", "still broken", "我说过了", "又"…). It reads nothing from your pool, sends
nothing anywhere, and exits 0 on any error.

Hosts without hooks still work: the `pitt` skill description plus the entry rule are enough for a capable
model; the hook only makes the "I told you already" moment deterministic.

## Host notes

- **Codex** keeps a hook trust list. After `pitt link`, open interactive Codex once and approve the
  new `UserPromptSubmit` hook; until then the hook does not run (`pitt doctor` shows when it last
  fired). PITT never writes the trust record for you. Large `~/.codex/skills` folders can hit
  Codex's skill-scan limit; the entry rule in `AGENTS.md` therefore lists each catalog's absolute
  path, so lookup works even when the skill was not loaded.
- **Claude Code** runs the hook in interactive and `-p` sessions.
- **DeepSeek Harness** reads `$DSH_HOME/skills` and `$DSH_HOME/AGENTS.md`. Each running instance
  may use its own home, so pass it once: `pitt link --host dsh --dsh-home <dir>` (remembered in
  `config.json`). The hook runs through `@deepseek-ai/dsh-hooks-claude-code`, mounted by a
  `# pitt:begin … # pitt:end` block in the home patch; the instance must be restarted to load it.
