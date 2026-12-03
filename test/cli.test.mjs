import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const BIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'pitt.mjs');

function sandbox() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pitt-test-'));
  const home = path.join(root, 'home');
  fs.mkdirSync(path.join(home, '.claude'), { recursive: true });
  fs.mkdirSync(path.join(home, '.codex'), { recursive: true });
  fs.writeFileSync(path.join(home, '.claude', 'CLAUDE.md'), 'existing rules\n');
  fs.writeFileSync(path.join(home, '.codex', 'hooks.json'), JSON.stringify({ hooks: { UserPromptSubmit: [{ hooks: [{ type: 'command', command: 'other-tool', timeout: 10 }] }] } }));
  const env = { ...process.env, PITT_HOST_HOME: home, PITT_HOME: path.join(home, '.pitt') };
  delete env.DSH_HOME; // never touch a real harness home from tests
  const run = (...args) => execFileSync('node', [BIN, ...args], { env }).toString();
  const hook = (input) => spawnSync('node', [BIN, 'hook'], { env, input: JSON.stringify(input) }).stdout.toString();
  return { home, run, hook, pitt: env.PITT_HOME };
}

test('init → new → add → catalog → seen promotes → link/unlink', () => {
  const s = sandbox();
  s.run('init', '--lang', 'zh');
  assert.ok(fs.existsSync(path.join(s.pitt, '.git')));
  assert.ok(fs.existsSync(path.join(s.pitt, 'runtime', 'core', 'pitt', 'SKILL.md')));
  assert.ok(fs.existsSync(path.join(s.pitt, 'runtime', 'core', 'pitt', 'protocol.md')));

  s.run('new', 'demo-skin', '--desc', 'Demo IME skin work', '--topics', '布局,字体');
  const skill = path.join(s.pitt, 'domains', 'pitt-demo-skin', 'SKILL.md');
  assert.match(fs.readFileSync(skill, 'utf8'), /name: pitt-demo-skin/);

  const o = s.run('add', 'demo-skin', '--applies', 'test scope', '--topic', '布局', '--id', 'img-nine-slice', '--line', 'iOS 按键背景图拉伸变形: 边角发糊', '--said', '边上糊了', '--source', 'claude:abc');
  assert.match(o, /📝 PITT 记录 · 新线索 \[img-nine-slice\]/);
  // SKILL.md is a router only: no pit lines, one row per topic pointing at topics/*.md
  const router = fs.readFileSync(skill, 'utf8');
  assert.doesNotMatch(router, /\[img-nine-slice\]/);
  assert.match(router, /\| 布局 \|  \| `topics\/t-[0-9a-f]{6}\.md` · 1 条 \|/);
  assert.doesNotMatch(router, /🧾 PITT 命中/);
  const topicFile = (name) => path.join(path.dirname(skill), fs.readFileSync(skill, 'utf8').match(new RegExp(`\\| ${name} \\|[^|]*\\| \`([^\`]+)\``))[1]);
  let cat = fs.readFileSync(topicFile('布局'), 'utf8');
  assert.match(cat, /^# 布局\n/);
  assert.match(cat, /- \[img-nine-slice\] iOS 按键背景图拉伸变形: 边角发糊 · 线索 · 推测/);
  assert.match(cat, /## 回执[\s\S]*🕳️ PITT 查找[\s\S]*🧾 PITT 命中/);
  assert.match(fs.readFileSync(topicFile('字体'), 'utf8'), /（还没有记录）/);

  const pit = fs.readFileSync(path.join(s.pitt, 'domains', 'pitt-demo-skin', 'pits', 'img-nine-slice.md'), 'utf8');
  assert.match(pit, /line: "iOS 按键背景图拉伸变形: 边角发糊"/);

  const p = s.run('seen', 'demo-skin', 'img-nine-slice', '--said', '九宫格又失效', '--source', 'codex:def');
  assert.match(p, /⬆️ PITT 晋升 · \[img-nine-slice\] 线索 → 规则（第 2 次）/);
  cat = fs.readFileSync(topicFile('布局'), 'utf8');
  assert.match(cat, /· 规则 · 推测 · ×2/);
  assert.match(fs.readFileSync(skill, 'utf8'), /· 1 条 · 1 条规则 \|/);

  s.run('add', 'demo-skin', '--applies', 'test scope', '--topic', '字体', '--id', 'font-pt', '--line', 'iOS 字号比设计稿大三倍', '--evidence', 'device');
  // --topic also accepts a topic's slug (the topics/<slug>.md name agents see)
  const pj = path.join(s.pitt, 'domains', 'pitt-demo-skin', 'pitt.json');
  const meta = JSON.parse(fs.readFileSync(pj, 'utf8'));
  meta.topics = meta.topics.map((t) => (t === '字体' || t.name === '字体' ? { name: '字体', slug: 'text' } : t));
  fs.writeFileSync(pj, JSON.stringify(meta));
  s.run('add', 'demo-skin', '--applies', 'test scope', '--topic', 'text', '--id', 'font-by-slug', '--line', 'Android 字体图标偏上');
  assert.match(fs.readFileSync(path.join(s.pitt, 'domains', 'pitt-demo-skin', 'pits', 'font-by-slug.md'), 'utf8'), /^topic: 字体$/m);
  assert.ok(!JSON.parse(fs.readFileSync(pj, 'utf8')).topics.includes('text'));
  assert.match(fs.readFileSync(topicFile('字体'), 'utf8'), /\[font-pt\] iOS 字号比设计稿大三倍 · 规则 · 真机/);

  s.run('mechanize', 'demo-skin', 'font-pt', '--where', 'lint.py:font-size');
  assert.match(fs.readFileSync(topicFile('字体'), 'utf8'), /\[font-pt\] .* · 已固化 → lint.py:font-size/);

  s.run('link');
  const claudeSkills = path.join(s.home, '.claude', 'skills');
  assert.ok(fs.lstatSync(path.join(claudeSkills, 'pitt')).isSymbolicLink());
  // one skill only: domains are reached through the hub's domain table
  assert.ok(!fs.existsSync(path.join(claudeSkills, 'pitt-demo-skin')));
  const hub = fs.readFileSync(path.join(claudeSkills, 'pitt', 'SKILL.md'), 'utf8');
  assert.match(hub, /^---\nname: pitt\ndescription: ".*领域：demo-skin \(Demo IME skin work\)"/);
  assert.match(hub, new RegExp(`\\| pitt-demo-skin \\| Demo IME skin work \\| \`${path.join(s.pitt, 'domains', 'pitt-demo-skin', 'SKILL.md').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\` \\| — \\|`));
  assert.ok(fs.existsSync(path.join(claudeSkills, 'pitt', 'protocol.md')));
  const rules = fs.readFileSync(path.join(s.home, '.claude', 'CLAUDE.md'), 'utf8');
  assert.match(rules, /^existing rules/);
  assert.match(rules, /<!-- pitt:begin -->[\s\S]*runtime\/core\/pitt\/SKILL\.md[\s\S]*<!-- pitt:end -->/);
  assert.doesNotMatch(rules, /pitt-demo-skin/);
  const codexHooks = JSON.parse(fs.readFileSync(path.join(s.home, '.codex', 'hooks.json'), 'utf8'));
  const cmds = codexHooks.hooks.UserPromptSubmit.flatMap((g) => g.hooks.map((h) => h.command));
  assert.ok(cmds.includes('other-tool'));
  assert.ok(cmds.some((c) => c.includes('pitt.mjs" hook')));
  s.run('link'); // idempotent
  const again = JSON.parse(fs.readFileSync(path.join(s.home, '.codex', 'hooks.json'), 'utf8'));
  assert.equal(again.hooks.UserPromptSubmit.flatMap((g) => g.hooks).length, 2);
  assert.equal((fs.readFileSync(path.join(s.home, '.claude', 'CLAUDE.md'), 'utf8').match(/pitt:begin/g) || []).length, 1);

  // new domain after link shows up in the hub, not as a skill
  s.run('new', 'other', '--desc', 'Other');
  assert.ok(!fs.existsSync(path.join(claudeSkills, 'pitt-other')));
  assert.match(fs.readFileSync(path.join(claudeSkills, 'pitt', 'SKILL.md'), 'utf8'), /\| pitt-other \| Other \|/);
  // pin mounts a domain as its own skill; unpin removes it; stale per-domain links are cleaned
  s.run('link', '--pin', 'demo-skin');
  assert.ok(fs.lstatSync(path.join(claudeSkills, 'pitt-demo-skin')).isSymbolicLink());
  fs.symlinkSync(path.join(s.pitt, 'domains', 'pitt-other'), path.join(claudeSkills, 'pitt-other'));
  s.run('link', '--unpin', 'demo-skin');
  assert.ok(!fs.existsSync(path.join(claudeSkills, 'pitt-demo-skin')));
  assert.ok(!fs.existsSync(path.join(claudeSkills, 'pitt-other')));

  s.run('unlink');
  assert.ok(!fs.existsSync(path.join(claudeSkills, 'pitt')));
  assert.equal(fs.readFileSync(path.join(s.home, '.claude', 'CLAUDE.md'), 'utf8').trim(), 'existing rules');
  const after = JSON.parse(fs.readFileSync(path.join(s.home, '.codex', 'hooks.json'), 'utf8'));
  assert.deepEqual(after.hooks.UserPromptSubmit.flatMap((g) => g.hooks.map((h) => h.command)), ['other-tool']);

  const log = execFileSync('git', ['log', '--oneline'], { cwd: s.pitt }).toString();
  assert.match(log, /seen img-nine-slice/);
});

test('hook: nudges only on repetition signals, fail-open on garbage', () => {
  const s = sandbox();
  s.run('init', '--lang', 'zh'); s.run('new', 'x', '--desc', 'X');
  assert.equal(s.hook({ hook_event_name: 'UserPromptSubmit', prompt: '帮我做一个新皮肤' }), '');
  const o = JSON.parse(s.hook({ hook_event_name: 'UserPromptSubmit', prompt: '横屏又错位了，我说过了' }));
  assert.equal(o.hookSpecificOutput.hookEventName, 'UserPromptSubmit');
  assert.match(o.hookSpecificOutput.additionalContext, /PITT/);
  assert.match(s.hook({ prompt: 'the build is still broken, same issue as last time' }), /PITT/);
  assert.equal(s.hook({ prompt: 'Another Claude session sent a message:\n<agent-message from="x">上次又失败了</agent-message>' }), '');
  assert.equal(s.hook({ prompt: '请看这段日志：' + 'x'.repeat(500) + ' 又失败了' }), '');
  // bare 又 as "in turn" is not a repetition signal
  assert.equal(s.hook({ prompt: '有横向有纵向。纵向可能又是新的横向，延伸出更纵的纵向' }), '');
  assert.match(s.hook({ prompt: 'author.txt 又写成带 BOM 的了' }), /PITT/);
  assert.match(s.hook({ prompt: '又是这个问题' }), /PITT/);
  const bad = spawnSync('node', [BIN, 'hook'], { env: { ...process.env, PITT_HOME: s.pitt }, input: 'not json' });
  assert.equal(bad.status, 0); assert.equal(bad.stdout.toString(), '');
});

test('router: topic objects with slug/when, stale topic files removed', () => {
  const s = sandbox();
  s.run('init', '--lang', 'zh'); s.run('new', 'big', '--desc', 'Big');
  const dp = path.join(s.pitt, 'domains', 'pitt-big');
  fs.writeFileSync(path.join(dp, 'pitt.json'), JSON.stringify({ topics: [{ name: '布局', slug: 'layout', when: '尺寸、九宫格 | 横屏' }, 'font'] }));
  for (let i = 0; i < 130; i++) {
    const topic = i < 100 ? '布局' : 'font';
    fs.writeFileSync(path.join(dp, 'pits', `p${i}.md`), `---\nid: p${i}\ntopic: ${topic}\nline: case ${i}\nseen: 1\nevidence: lab\n---\nbody\n`);
  }
  fs.mkdirSync(path.join(dp, 'topics'), { recursive: true });
  fs.writeFileSync(path.join(dp, 'topics', 'stale.md'), 'old');
  s.run('reindex', 'big');
  const router = fs.readFileSync(path.join(dp, 'SKILL.md'), 'utf8');
  assert.match(router, /\| 布局 \| 尺寸、九宫格 \/ 横屏 \| `topics\/layout.md` · 100 条 \|/);
  assert.match(router, /\| font \|  \| `topics\/font.md` · 30 条 \|/);
  assert.ok(router.split('\n').length < 40);
  assert.ok(fs.readFileSync(path.join(dp, 'topics', 'layout.md'), 'utf8').includes('[p5] case 5'));
  assert.ok(!fs.existsSync(path.join(dp, 'topics', 'stale.md')));
  // add into an object topic must not create a duplicate topic
  s.run('add', 'big', '--applies', 'test scope', '--topic', '布局', '--id', 'new-one', '--line', 'a brand new layout case');
  const meta = JSON.parse(fs.readFileSync(path.join(dp, 'pitt.json'), 'utf8'));
  assert.equal(meta.topics.length, 2);
  assert.equal(fs.readdirSync(path.join(dp, 'topics')).length, 2);
  assert.match(fs.readFileSync(path.join(dp, 'SKILL.md'), 'utf8'), /`topics\/layout.md` · 101 条/);
});

test('dsh host: skills, entry rule, hook bridge mount; idempotent; unlink restores', () => {
  const s = sandbox();
  const dsh = path.join(s.home, 'dsh-home');
  fs.mkdirSync(dsh, { recursive: true });
  const patch = '- insert:\n  - id: other-plugin\n    name: /x/other.mjs\n';
  fs.writeFileSync(path.join(dsh, 'cordis.patch.yml'), patch);
  fs.writeFileSync(path.join(dsh, 'AGENTS.md'), '# local rules\n');
  s.run('init', '--lang', 'zh');
  s.run('new', 'demo', '--desc', 'Demo domain');
  s.run('link', '--host', 'dsh', '--dsh-home', dsh);
  s.run('link', '--host', 'dsh'); // remembered home, second run must not duplicate
  assert.ok(fs.lstatSync(path.join(dsh, 'skills', 'pitt')).isSymbolicLink());
  assert.ok(!fs.existsSync(path.join(dsh, 'skills', 'pitt-demo')));
  assert.match(fs.readFileSync(path.join(dsh, 'AGENTS.md'), 'utf8'), /# local rules[\s\S]*<!-- pitt:begin -->/);
  const yml = fs.readFileSync(path.join(dsh, 'cordis.patch.yml'), 'utf8');
  assert.ok(yml.startsWith(patch));
  assert.equal(yml.match(/# pitt:begin/g).length, 1);
  assert.match(yml, /name: '@deepseek-ai\/dsh-hooks-claude-code'/);
  const hooksFile = JSON.parse(yml.match(/configPath: (".*")/)[1]);
  assert.ok(hooksFile.startsWith(s.pitt));
  assert.match(fs.readFileSync(hooksFile, 'utf8'), /pitt\.mjs\\" hook/);
  assert.ok(fs.readFileSync(path.join(s.pitt, '.gitignore'), 'utf8').includes('hosts/'));
  s.run('unlink', '--host', 'dsh');
  assert.equal(fs.readFileSync(path.join(dsh, 'cordis.patch.yml'), 'utf8'), patch);
  assert.equal(fs.readFileSync(path.join(dsh, 'AGENTS.md'), 'utf8').trim(), '# local rules');
  assert.ok(!fs.existsSync(path.join(dsh, 'skills', 'pitt')));
});

test('domain graph: uses → upstream table, seen --from suggests lift, lift moves + redirects', () => {
  const s = sandbox();
  s.run('init', '--lang', 'zh');
  const D = (d) => path.join(s.pitt, 'domains', `pitt-${d}`);
  const json = (d) => JSON.parse(fs.readFileSync(path.join(D(d), 'pitt.json'), 'utf8'));
  s.run('new', 'ios', '--desc', 'iOS app development. Xcode, signing, devices', '--topics', '真机');
  s.run('new', 'ios-keyboard', '--desc', 'iOS keyboard extensions. memory, full access', '--uses', 'ios');
  s.run('new', 'skin', '--desc', 'IME skins', '--uses', 'ios-keyboard', '--topics', '环境');
  s.run('new', 'other-ime', '--desc', 'Another IME', '--uses', 'ios-keyboard');
  s.run('new', 'notes', '--desc', 'Notes app');

  // router lists upstream two levels deep, with relative paths
  const router = fs.readFileSync(path.join(D('skin'), 'SKILL.md'), 'utf8');
  assert.match(router, /## 上游经验/);
  assert.match(router, /\| pitt-ios-keyboard \| iOS keyboard extensions \| `\.\.\/pitt-ios-keyboard\/SKILL\.md` \|/);
  assert.match(router, /\| pitt-ios （经 pitt-ios-keyboard） \| iOS app development \|/);
  assert.doesNotMatch(fs.readFileSync(path.join(D('notes'), 'SKILL.md'), 'utf8'), /上游经验/);
  assert.match(s.run('uses', 'skin'), /pitt-skin → pitt-ios-keyboard, pitt-ios \(via pitt-ios-keyboard\)/);

  s.run('add', 'skin', '--applies', 'test scope', '--topic', '环境', '--id', 'kb-77mb', '--line', 'keyboard crashes after typing a long sentence');
  // hit from a sibling that shares an upstream → suggest that upstream
  let o = s.run('seen', 'skin', 'kb-77mb', '--from', 'other-ime');
  assert.match(o, /⬆️ PITT 晋升/);
  assert.match(o, /⤴️ 可上提 · \[kb-77mb\] 记在 pitt-skin，这次在 pitt-other-ime 遇到 → 共同上游 pitt-ios-keyboard/);
  // hit from an unrelated domain → no common upstream
  o = s.run('seen', 'skin', 'kb-77mb', '--from', 'notes');
  assert.match(o, /还没有共同上游/);
  // hit from the same domain → no hint
  assert.doesNotMatch(s.run('seen', 'skin', 'kb-77mb', '--from', 'skin'), /⤴️/);

  o = s.run('lift', 'skin', 'kb-77mb', '--to', 'ios-keyboard', '--topic', '内存与限制');
  assert.match(o, /⤴️ PITT 上提 · \[kb-77mb\] pitt-skin → pitt-ios-keyboard/);
  assert.ok(!fs.existsSync(path.join(D('skin'), 'pits', 'kb-77mb.md')));
  const moved = fs.readFileSync(path.join(D('ios-keyboard'), 'pits', 'kb-77mb.md'), 'utf8');
  assert.match(moved, /topic: 内存与限制/);
  assert.match(moved, /lifted_from:\n  - skin/);
  assert.equal(json('skin').moved['kb-77mb'], 'ios-keyboard');
  assert.deepEqual(json('skin').uses, ['ios-keyboard']); // already upstream: not duplicated
  assert.match(fs.readFileSync(path.join(D('ios-keyboard'), 'topics', fs.readdirSync(path.join(D('ios-keyboard'), 'topics'))[0]), 'utf8'), /\[kb-77mb\]/);
  // old id still resolves through the redirect; from a domain that now builds on it → no hint
  o = s.run('seen', 'skin', 'kb-77mb', '--from', 'skin');
  assert.match(o, /seen=5/);
  assert.doesNotMatch(o, /⤴️/);

  // lift into a new platform domain with --also wires both domains to it
  s.run('add', 'notes', '--applies', 'test scope', '--topic', '真机', '--id', 'xcuitest-timeout', '--line', 'UI automation on a real iPhone times out');
  s.run('lift', 'notes', 'xcuitest-timeout', '--to', 'ios', '--also', 'skin');
  assert.deepEqual(json('notes').uses, ['ios']);
  assert.deepEqual(json('skin').uses, ['ios-keyboard']); // reaches ios through ios-keyboard already

  // cycles are reported by uses and doctor
  assert.match(s.run('uses', 'ios', 'skin'), /cycle: pitt-ios → pitt-skin → pitt-ios-keyboard → pitt-ios/);
  const doc = spawnSync('node', [BIN, 'doctor'], { env: { ...process.env, PITT_HOST_HOME: s.home, PITT_HOME: s.pitt } }).stdout.toString();
  assert.match(doc, /❌ pitt-ios: upstream cycle/);
  s.run('uses', 'ios', ''); // clear
  assert.equal(json('ios').uses, undefined);
});

test('hub: description stays under the Agent Skills cap; many domains split into groups', () => {
  const s = sandbox();
  s.run('init', '--lang', 'en');
  for (let i = 0; i < 45; i++) {
    s.run('new', `d${i}`, '--desc', `Domain number ${i} with a fairly long description of what it covers`);
    const pj = path.join(s.pitt, 'domains', `pitt-d${i}`, 'pitt.json');
    const m = JSON.parse(fs.readFileSync(pj, 'utf8')); m.group = i % 2 ? 'platform' : 'industry';
    fs.writeFileSync(pj, JSON.stringify(m));
  }
  s.run('reindex');
  const hubDir = path.join(s.pitt, 'runtime', 'core', 'pitt');
  const hub = fs.readFileSync(path.join(hubDir, 'SKILL.md'), 'utf8');
  const desc = JSON.parse(hub.match(/^description: (".*")$/m)[1]);
  assert.ok(desc.length <= 1024, `description ${desc.length}`);
  assert.match(desc, /; \+\d+$/);
  assert.match(hub, /\| platform \| .* \| `index\/platform.md` · 22 \|/);
  assert.match(hub, /\| industry \| .* \| `index\/industry.md` · 23 \|/);
  assert.doesNotMatch(hub, /\| pitt-d1 \|/);
  assert.match(fs.readFileSync(path.join(hubDir, 'index', 'platform.md'), 'utf8'), /\| pitt-d1 \| Domain number 1 /);
  // init refreshes the runtime and rebuilds the hub
  s.run('init');
  assert.ok(fs.existsSync(path.join(hubDir, 'index', 'platform.md')));
});

test('reindex drops the legacy per-domain trigger sentence from descriptions', () => {
  const s = sandbox();
  s.run('init', '--lang', 'en');
  s.run('new', 'old', '--desc', 'Old domain');
  const f = path.join(s.pitt, 'domains', 'pitt-old', 'SKILL.md');
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('description: Old domain', 'description: Old domain. PITT experience pool (pitfalls, key paths, vertical facts) — read this catalog before working in this domain, when switching topic, when stuck, or before declaring done; follow the `pitt` protocol skill.'));
  s.run('reindex', 'old');
  assert.match(fs.readFileSync(f, 'utf8'), /^description: Old domain$/m);
});

test('adopt: promotion prints the scope check; approved rules land in a tagged block; declined is remembered', () => {
  const s = sandbox();
  s.run('init', '--lang', 'en');
  s.run('new', 'box', '--desc', 'Box', '--topics', 'env');
  s.run('link', '--host', 'claude,codex', '--no-hooks');
  s.run('add', 'box', '--applies', 'test scope', '--topic', 'env', '--id', 'nice-heavy-jobs', '--line', 'local proxy stalls while a heavy build runs');
  const o = s.run('seen', 'box', 'nice-heavy-jobs');
  assert.match(o, /⬆️ PITT promoted/);
  assert.match(o, /🧭 Scope check · \[nice-heavy-jobs\].*pitt adopt box nice-heavy-jobs/);

  const proj = path.join(s.home, 'repo', 'AGENTS.md');
  fs.mkdirSync(path.dirname(proj), { recursive: true });
  fs.writeFileSync(proj, '# Repo\n');
  s.run('adopt', 'box', 'nice-heavy-jobs', '--to', proj, '--rule', 'Run heavy jobs under nice -n 15');
  s.run('adopt', 'box', 'nice-heavy-jobs', '--to', proj, '--rule', 'Run heavy jobs under nice -n 15, workers ≤ cores−4');
  const pt = fs.readFileSync(proj, 'utf8');
  assert.match(pt, /^# Repo/);
  assert.equal(pt.match(/\(pitt-box\/nice-heavy-jobs\)/g).length, 1, 'same pit replaces its line');
  assert.match(pt, /- Run heavy jobs under nice -n 15, workers ≤ cores−4 \(pitt-box\/nice-heavy-jobs\)/);
  // project adoption keeps the pit live for other repos
  assert.match(fs.readFileSync(path.join(s.pitt, 'domains', 'pitt-box', 'pits', 'nice-heavy-jobs.md'), 'utf8'), /status: rule/);

  const out = s.run('adopt', 'box', 'nice-heavy-jobs', '--to', 'hosts', '--rule', 'Run heavy jobs under nice -n 15');
  assert.match(out, /📌 PITT rule written/);
  for (const f of [path.join(s.home, '.claude', 'CLAUDE.md'), path.join(s.home, '.codex', 'AGENTS.md')]) {
    const t = fs.readFileSync(f, 'utf8');
    assert.match(t, /<!-- pitt:rules:begin -->[\s\S]*nice -n 15 \(pitt-box\/nice-heavy-jobs\)[\s\S]*<!-- pitt:rules:end -->/);
    assert.match(t, /<!-- pitt:begin -->/, 'entry block untouched');
  }
  assert.match(fs.readFileSync(path.join(s.pitt, 'domains', 'pitt-box', 'topics', 'env.md'), 'utf8'), /mechanized → AGENTS\.md \(hosts\)/);
  // relinking must not wipe adopted rules
  s.run('link', '--host', 'claude', '--no-hooks');
  assert.match(fs.readFileSync(path.join(s.home, '.claude', 'CLAUDE.md'), 'utf8'), /pitt-box\/nice-heavy-jobs/);

  s.run('add', 'box', '--applies', 'test scope', '--topic', 'env', '--id', 'narrow-one', '--line', 'one screen flickers');
  s.run('adopt', 'box', 'narrow-one', '--declined');
  const o2 = s.run('seen', 'box', 'narrow-one');
  assert.match(o2, /⬆️/);
  assert.doesNotMatch(o2, /🧭/, 'declined pits are not offered again');
});

test('add requires --applies; distinguish records not_for on both catalog and siblings', () => {
  const s = sandbox();
  s.run('init', '--lang', 'zh');
  s.run('new', 'app', '--desc', 'App work', '--topics', '布局');
  const r = spawnSync('node', [BIN, 'add', 'app', '--topic', '布局', '--id', 'cell-header', '--line', '表头错位'], { env: { ...process.env, PITT_HOST_HOME: s.home, PITT_HOME: s.pitt } });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr.toString(), /--applies 必填/);

  const o = s.run('add', 'app', '--topic', '布局', '--id', 'cell-header', '--line', 'cell 内吸顶表头在分屏改宽后错位', '--applies', '表头画在每个列表 cell 里；iPad 分屏改宽');
  assert.match(o, /⚠️ \[cell-header\] 正文是空的/);
  s.run('add', 'app', '--topic', '布局', '--id', 'overlay-header', '--line', '列表上方悬浮表头在分屏改宽后被遮住', '--applies', '表头作为浮层钉在列表上方，不随 cell 布局');

  const d = s.run('distinguish', 'app', 'cell-header', '--not-for', '表头是列表上方浮层的页面（悬浮表头）', '--see', 'overlay-header');
  assert.match(d, /🔀 PITT 区分 · \[cell-header\] 不适用于: 表头是列表上方浮层的页面/);
  const pits = path.join(s.pitt, 'domains', 'pitt-app', 'pits');
  assert.match(fs.readFileSync(path.join(pits, 'cell-header.md'), 'utf8'), /not_for:[\s\S]*悬浮表头[\s\S]*see:[\s\S]*overlay-header/);
  assert.match(fs.readFileSync(path.join(pits, 'overlay-header.md'), 'utf8'), /see:[\s\S]*cell-header/);
  const topics = path.join(s.pitt, 'domains', 'pitt-app', 'topics');
  const cat = fs.readdirSync(topics).map((f) => fs.readFileSync(path.join(topics, f), 'utf8')).join('\n');
  assert.match(cat, /\[cell-header\] cell 内吸顶表头在分屏改宽后错位 · 线索 · 推测 · 不适用: 表头是列表上方浮层的页面（悬浮表头）/);
  assert.match(cat, /前提对照: 相同/);
});
