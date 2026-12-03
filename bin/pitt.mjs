#!/usr/bin/env node
// PITT — portable pitfall & domain-experience pool for coding agents.
// Zero dependencies. Node >= 18.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const VERSION = '0.1.0';
const SELF = fileURLToPath(import.meta.url);
const PKG_ROOT = path.resolve(path.dirname(SELF), '..');

// ---------- paths ----------
const hostHome = () => process.env.PITT_HOST_HOME || os.homedir();
const pittHome = () => path.resolve(process.env.PITT_HOME || path.join(hostHome(), '.pitt'));
const domainsDir = () => path.join(pittHome(), 'domains');
const runtimeDir = () => path.join(pittHome(), 'runtime');
const configPath = () => path.join(pittHome(), 'config.json');

// ---------- small utils ----------
const exists = (p) => { try { fs.lstatSync(p); return true; } catch { return false; } };
const read = (p, d = '') => { try { return fs.readFileSync(p, 'utf8'); } catch { return d; } };
const write = (p, s) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); };
const readJSON = (p, d) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return d; } };
const writeJSON = (p, o) => write(p, JSON.stringify(o, null, 2) + '\n');
const today = () => new Date().toISOString().slice(0, 10);
const die = (msg, code = 1) => { process.stderr.write(`pitt: ${msg}\n`); process.exit(code); };
const out = (s = '') => process.stdout.write(s + '\n');

function parseArgs(argv) {
  const pos = []; const opt = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const eq = k.indexOf('=');
      if (eq >= 0) push(opt, k.slice(0, eq), k.slice(eq + 1));
      else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) push(opt, k, argv[++i]);
      else push(opt, k, true);
    } else pos.push(a);
  }
  return { pos, opt };
}
function push(o, k, v) { if (k in o) o[k] = [].concat(o[k], v); else o[k] = v; }
const many = (v) => (v === undefined || v === true ? [] : [].concat(v)).flatMap(String).filter(Boolean);
const one = (v) => (Array.isArray(v) ? v[v.length - 1] : v === true ? undefined : v);

// ---------- frontmatter (tiny YAML subset: scalars + string lists) ----------
export function parseFrontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!m) return { data: {}, body: text };
  const data = {}; let listKey = null;
  for (const raw of m[1].split(/\r?\n/)) {
    if (!raw.trim() || raw.trim().startsWith('#')) continue;
    const li = /^\s+-\s+(.*)$/.exec(raw);
    if (li && listKey) { data[listKey].push(scalar(li[1])); continue; }
    const kv = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(raw);
    if (!kv) continue;
    const [, k, v] = kv;
    if (v === '') { data[k] = []; listKey = k; continue; }
    listKey = null;
    if (v.startsWith('[') && v.endsWith(']')) {
      data[k] = v.slice(1, -1).split(',').map((s) => scalar(s.trim())).filter((s) => s !== '');
    } else data[k] = scalar(v);
  }
  return { data, body: m[2] };
}
function scalar(v) {
  v = v.trim();
  if (v.startsWith('"')) { try { return JSON.parse(v); } catch { return v.slice(1, -1); } }
  if (v.startsWith("'") && v.endsWith("'")) return v.slice(1, -1).replace(/''/g, "'");
  v = v.replace(/\s+#.*$/, '');
  if (/^-?\d+$/.test(v)) return Number(v);
  return v;
}
function yamlStr(v) {
  const s = String(v);
  if (s === '' || /^[\s\-?:,\[\]{}#&*!|>'"%@`]/.test(s) || /:\s|\s#|^\d+$|\n/.test(s)) return JSON.stringify(s);
  return s;
}
export function stringifyFrontmatter(data, body) {
  const order = ['id', 'topic', 'line', 'status', 'evidence', 'applies', 'seen', 'mechanism', 'created', 'updated', 'said', 'sources'];
  const keys = [...order.filter((k) => k in data), ...Object.keys(data).filter((k) => !order.includes(k))];
  const lines = ['---'];
  for (const k of keys) {
    const v = data[k];
    if (Array.isArray(v)) {
      if (!v.length) continue;
      lines.push(`${k}:`); for (const x of v) lines.push(`  - ${yamlStr(x)}`);
    } else if (v !== undefined && v !== null && v !== '') lines.push(`${k}: ${typeof v === 'number' ? v : yamlStr(v)}`);
  }
  lines.push('---');
  return lines.join('\n') + '\n' + (body.startsWith('\n') ? body.slice(1) : body);
}

// ---------- config & i18n ----------
function loadConfig() { return readJSON(configPath(), null); }
function lang() { return (loadConfig() || {}).lang || 'zh'; }
const L = {
  zh: {
    rule: '规则', clue: '线索', mechanized: '已固化', device: '真机', lab: '实验室', guess: '推测',
    noPits: '（还没有记录）',
    route: (n) => `## 怎么查\n\n1. 从下表挑 1–2 个主题，打开对应的 \`topics/*.md\`。\n2. 按意思挑出与当前情况相近的行，只打开这几行的 \`pits/<id>.md\`。\n3. 行动前按主题目录末尾的格式输出回执。\n\n## 主题（共 ${n} 条）\n`,
    routeHead: '| 主题 | 什么时候来 | 目录 |\n| --- | --- | --- |',
    count: (n, r) => `${n} 条${r ? ` · ${r} 条规则` : ''}`,
    recorded: (st, id, d, tp) => `📝 PITT 记录 · 新${st} [${id}] · pitt-${d} › ${tp}`,
    promoted: (id, n) => `⬆️ PITT 晋升 · [${id}] 线索 → 规则（第 ${n} 次）`,
    updated: (id, n, st) => `🧾 PITT 更新 · [${id}] seen=${n} · ${st}`,
    mechanizedMsg: (id, w) => `🔒 PITT 固化 · [${id}] → ${w}`,
    archivedMsg: (id) => `🗄️ PITT 归档 · [${id}]`,
    notFor: '不适用',
    needApplies: '--applies 必填：写这条经验成立的实质前提——对象是什么、画在哪一层/怎么实现、平台与版本。下次命中时要拿它和当时的情况对照。',
    emptyBody: (id) => `⚠️ [${id}] 正文是空的：补上 症状 / 根因 / 修法 / 别做，否则下次只能看目录行猜。`,
    distinguished: (id, nf, see) => `🔀 PITT 区分 · [${id}] 不适用于: ${nf}${see ? ` · 参见 [${see}]` : ''}`,
    adoptHint: (d, id) => `🧭 宏观判断 · [${id}]：只有它对整个项目、或你所有项目的每个任务都成立，并能写成一句常驻规则时，才问用户要不要写进项目或宿主的 AGENTS.md（pitt adopt ${d} ${id} --to project|hosts --rule "…"）。标准见 ${path.join(hubDir(), 'protocol.md')} 第 4 节；不够宏观就忽略这条提示。`,
    adopted: (id, files) => `📌 PITT 写入规则 · [${id}] → ${files.join('、')}`,
    adoptDeclined: (id) => `🧭 PITT 不升规则 · [${id}]（用户不要，以后不再问）`,
    rulesHead: '## PITT 常驻规则\n\n用户确认过、足够泛用的经验，从 PITT 升上来的。每行末尾是出处。',
    receipt: '## 回执（行动前输出）\n\n多行输出，不要压成一行：\n\n```\n🕳️ PITT 查找 · pitt-<领域> › <主题>\n- 原因: 开工 / 转主题 / 卡住 / 交付前 / 用户说"又"\n- 也查了: pitt-<上游> › <主题>（有上游且问题落在平台/工具链层时）\n\n🧾 PITT 命中\n- [<id>] <目录行> → 本次: <这次怎么用>\n- 证据: <真机|实验室|推测> · <坑文件 applies 字段原文> · 见过 <seen> 次\n- 前提对照: 相同 <…> · 不同 <…> → 直接用 | 只当类比\n```\n\n没有合适的行：`🕳️ PITT 未命中 · pitt-<领域> › <主题>` + `- 已看: <主题>`。被纠正 / 修好 / 验收通过时用 `pitt add`（记在当前领域）或 `pitt seen <坑所在领域> <id> --from <当前领域>` 记录并输出 `📝 PITT 记录`；命令提示 `⤴️ 可上提` 时照做。',
    upHead: '## 上游经验\n\n本领域建立在下面这些领域之上。问题落在平台、工具链、设备这一层时，也用同样的方法查它们的路由；上下冲突时本领域说了算。\n',
    upTableHead: '| 领域 | 管什么 | 路由 |\n| --- | --- | --- |',
    upVia: (v) => `（经 pitt-${v}）`,
    upMissing: '（还没建）',
    liftHint: (id, here, from, to) => `⤴️ 可上提 · [${id}] 记在 pitt-${here}，这次在 pitt-${from} 遇到 → 共同上游 pitt-${to}\n   pitt lift ${here} ${id} --to ${to}`,
    liftNoCommon: (id, here, from) => `⤴️ 可上提 · [${id}] 记在 pitt-${here}，这次在 pitt-${from} 遇到，但两者还没有共同上游\n   pitt new <平台> --desc "..." 后：pitt lift ${here} ${id} --to <平台> --also ${from}`,
    lifted: (id, from, to) => `⤴️ PITT 上提 · [${id}] pitt-${from} → pitt-${to}`,
    topicHelp: '每行 = 一个坑：何时会踩（场景 + 症状）。按意思挑行，再打开 `../pits/<id>.md` 看修法。`规则` 在前提对得上时必须遵守，前提有实质不同就只当类比；`线索` 需验证，`已固化` 已修进代码/检查；`不适用` 列出已知对不上的情况。',
    block: (hub) => [
      '## PITT 经验池',
      `垂类/项目经验（踩过的坑、关键路径、领域事实）统一放在 \`pitt\` skill：\`${hub}\`（宿主没加载 skill 时直接读这个路径）。它不是生产 skill，不要把经验写进生产 skill。`,
      '- 开工、转主题、同一问题第二次失败、用户说"又/还是/我说过了"、或准备说"完成"之前：打开它，从领域表挑对口领域往下查，先输出 `🕳️ PITT 查找` 回执再行动。',
      '- 用户纠正你、两次失败后修好、或真机/截图验收通过时：按协议记录（新坑记在当前领域），输出 `📝 PITT 记录`。',
    ].join('\n'),
    nudge: '🕳️ PITT 提醒：用户在提示这是重复或历史问题。先打开 `pitt` skill，从领域表找到相关领域查一遍并输出查找回执，再动手。',
    hubDesc: 'PITT 经验池：编程 Agent 共用的踩坑与垂类经验（坑、关键路径、领域事实），按领域组织。在下列领域开工、转主题、卡住（同一问题第二次失败，或用户说"又/还是/我说过了/again"）、交付前、被纠正或修好时使用。领域：',
    hubBody: (n, protocol) => `# PITT 经验池\n\n垂类与项目经验：模型自己推不出来的坑、关键路径、领域事实。这里只是入口，下面每个领域是一个文件夹。\n\n## 怎么查\n\n1. 从领域表挑对口的领域（跨领域就挑几个；没有对口的垂直领域时，挑最贴近的平台领域），打开它的路由。\n2. 路由 → \`topics/*.md\` 目录 → 只打开挑中的 \`pits/<id>.md\`。问题落在平台、工具链、设备层时，也查路由末尾「上游经验」里的领域。\n3. 行动前按主题目录末尾的格式输出回执。\n\n要记录、晋升、上提，或判断能不能升成常驻规则时，先读 \`${protocol}\`。\n\n## 领域（共 ${n} 个）\n`,
    hubHead: '| 领域 | 管什么 | 路由 | 上游 |\n| --- | --- | --- | --- |',
    hubGroupHead: '| 分组 | 包含 | 领域表 |\n| --- | --- | --- |',
    hubGroupHelp: '先挑分组，打开它的领域表，再挑领域。',
    otherGroup: '其他',
  },
  en: {
    rule: 'rule', clue: 'clue', mechanized: 'mechanized', device: 'device', lab: 'lab', guess: 'guess',
    noPits: '(nothing recorded yet)',
    route: (n) => `## How to look up\n\n1. Pick 1–2 topics from the table and open their \`topics/*.md\`.\n2. Pick the lines that resemble your situation by meaning; open only those \`pits/<id>.md\`.\n3. Print the receipt (format at the end of each topic file) before acting.\n\n## Topics (${n} pits)\n`,
    routeHead: '| Topic | Come here when | Catalog |\n| --- | --- | --- |',
    count: (n, r) => `${n} pit${n === 1 ? '' : 's'}${r ? ` · ${r} rule${r === 1 ? '' : 's'}` : ''}`,
    recorded: (st, id, d, tp) => `📝 PITT recorded · new ${st} [${id}] · pitt-${d} › ${tp}`,
    promoted: (id, n) => `⬆️ PITT promoted · [${id}] clue → rule (seen ${n}×)`,
    updated: (id, n, st) => `🧾 PITT updated · [${id}] seen=${n} · ${st}`,
    mechanizedMsg: (id, w) => `🔒 PITT mechanized · [${id}] → ${w}`,
    archivedMsg: (id) => `🗄️ PITT archived · [${id}]`,
    notFor: 'not for',
    needApplies: '--applies is required: the material preconditions this holds under — what the object is, how/where it is built, platform and version. The next hit is checked against it.',
    emptyBody: (id) => `⚠️ [${id}] has an empty body: fill in Symptom / Root cause / Fix / Don't, or the next agent can only guess from the catalog line.`,
    distinguished: (id, nf, see) => `🔀 PITT distinguished · [${id}] not for: ${nf}${see ? ` · see [${see}]` : ''}`,
    adoptHint: (d, id) => `🧭 Scope check · [${id}]: only if it holds for every task in the whole project, or in all of the user's projects, and fits one standing sentence, ask the user whether to write it into the project's or the hosts' AGENTS.md (pitt adopt ${d} ${id} --to project|hosts --rule "…"). Criteria: ${path.join(hubDir(), 'protocol.md')} §4. Otherwise ignore this hint.`,
    adopted: (id, files) => `📌 PITT rule written · [${id}] → ${files.join(', ')}`,
    adoptDeclined: (id) => `🧭 PITT not a standing rule · [${id}] (user declined; won't ask again)`,
    rulesHead: '## PITT standing rules\n\nExperience the user approved as broad enough to apply to every task, promoted from PITT. Each line ends with its source.',
    receipt: '## Receipt (print before acting)\n\nMulti-line, never squashed into one line:\n\n```\n🕳️ PITT lookup · pitt-<domain> › <topic>\n- why: task start / topic switch / stuck / before done / user said "again"\n- also: pitt-<upstream> › <topic> (when the problem sits at platform / toolchain level)\n\n🧾 PITT hit\n- [<id>] <catalog line> → now: <how it applies>\n- evidence: <device|lab|guess> · <applies text from the pit> · seen <seen> times\n- fit: same <…> · different <…> → apply | analogy only\n```\n\nNothing fits: `🕳️ PITT miss · pitt-<domain> › <topic>` + `- looked at: <topics>`. When corrected / fixed / verified, record with `pitt add` (in the current domain) or `pitt seen <pit\'s domain> <id> --from <current domain>` and print `📝 PITT`; follow a `⤴️ liftable` hint.',
    upHead: '## Upstream\n\nThis domain builds on the domains below. When the problem sits at platform / toolchain / device level, look up their routers the same way; on conflict this domain wins.\n',
    upTableHead: '| Domain | Covers | Router |\n| --- | --- | --- |',
    upVia: (v) => `(via pitt-${v})`,
    upMissing: '(not created yet)',
    liftHint: (id, here, from, to) => `⤴️ liftable · [${id}] lives in pitt-${here}, hit again in pitt-${from} → common upstream pitt-${to}\n   pitt lift ${here} ${id} --to ${to}`,
    liftNoCommon: (id, here, from) => `⤴️ liftable · [${id}] lives in pitt-${here}, hit again in pitt-${from}; they share no upstream yet\n   pitt new <platform> --desc "..." then: pitt lift ${here} ${id} --to <platform> --also ${from}`,
    lifted: (id, from, to) => `⤴️ PITT lifted · [${id}] pitt-${from} → pitt-${to}`,
    topicHelp: 'One line = one pit: when it bites (scene + symptom). Pick lines by meaning, then open `../pits/<id>.md` for the fix. `rule` is binding when its preconditions match, analogy only when they differ materially; `clue` needs verification, `mechanized` is enforced in code/checks; `not for` lists known mismatches.',
    block: (hub) => [
      '## PITT experience pool',
      `Vertical / project experience (pitfalls, key paths, domain facts) lives in the \`pitt\` skill: \`${hub}\` (read that path directly if the host did not load the skill). It is not a production skill; never store experience inside production skills.`,
      '- At task start, on topic switch, on the second failure of the same problem, when the user says "again / still / I told you", or before saying "done": open it, pick the matching domain from its table, look up, and print the `🕳️ PITT` lookup receipt before acting.',
      '- When the user corrects you, a fix lands after two failures, or a fix is verified on device/screenshot: record it per protocol (new pits go in the current domain) and print `📝 PITT`.',
    ].join('\n'),
    nudge: '🕳️ PITT nudge: the user signals a repeated or historical problem. Open the `pitt` skill, find the relevant domain in its table, look it up and print the lookup receipt before acting.',
    hubDesc: 'PITT experience pool: pitfalls and vertical know-how shared by coding agents (traps, key paths, domain facts), organised by domain. Use at task start in these domains, on topic switch, when stuck (second failure, or the user says "again / still / I told you"), before saying done, and when corrected or a fix is verified. Domains: ',
    hubBody: (n, protocol) => `# PITT experience pool\n\nVertical and project experience: traps, key paths and domain facts a model cannot derive by itself. This file is only the entry; each domain below is a folder.\n\n## How to look up\n\n1. Pick the matching domain(s) from the table (several if the work spans domains; with no vertical domain for the task, the closest platform domain) and open its router.\n2. Router → \`topics/*.md\` catalog → open only the \`pits/<id>.md\` you picked. When the problem sits at platform / toolchain / device level, also look up the domains in the router's Upstream table.\n3. Print the receipt (format at the end of each topic catalog) before acting.\n\nTo record, promote, lift or judge whether a pit should become a standing rule, read \`${protocol}\` first.\n\n## Domains (${n})\n`,
    hubHead: '| Domain | Covers | Router | Upstream |\n| --- | --- | --- | --- |',
    hubGroupHead: '| Group | Contains | Domain table |\n| --- | --- | --- |',
    hubGroupHelp: 'Pick a group, open its domain table, then pick a domain.',
    otherGroup: 'other',
  },
};
const T = () => L[lang()] || L.zh;

// ---------- git ----------
function git(args, cwd = pittHome()) {
  try { return execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] }).toString(); } catch { return null; }
}
function commit(msg) {
  if (!exists(path.join(pittHome(), '.git'))) return;
  git(['add', '-A']);
  git(['-c', 'user.name=pitt', '-c', 'user.email=pitt@localhost', 'commit', '-q', '-m', msg]);
}

// ---------- domains & pits ----------
const normDomain = (d) => String(d || '').replace(/^pitt-/i, '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
const domainPath = (d) => path.join(domainsDir(), `pitt-${normDomain(d)}`);
function requireDomain(d) {
  if (!d) die('missing <domain>');
  const p = domainPath(d);
  if (!exists(path.join(p, 'SKILL.md'))) die(`domain not found: pitt-${normDomain(d)} (run: pitt new ${normDomain(d)})`);
  return p;
}
function listDomains() {
  if (!exists(domainsDir())) return [];
  return fs.readdirSync(domainsDir()).filter((n) => n.startsWith('pitt-') && exists(path.join(domainsDir(), n, 'SKILL.md'))).sort();
}
function domainMeta(dp) { return readJSON(path.join(dp, 'pitt.json'), { topics: [] }); }
function loadPits(dp, { archived = false } = {}) {
  const dirs = [path.join(dp, 'pits')]; if (archived) dirs.push(path.join(dp, 'archive'));
  const pits = [];
  for (const dir of dirs) {
    if (!exists(dir)) continue;
    for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort()) {
      const file = path.join(dir, f);
      const { data, body } = parseFrontmatter(read(file));
      pits.push({ file, data: { id: f.replace(/\.md$/, ''), ...data }, body });
    }
  }
  return pits;
}
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
function makeId(line, topic) {
  const s = slug(line);
  if (s.length >= 8) return s;
  return `${slug(topic) || 'pit'}-${crypto.createHash('sha1').update(String(line)).digest('hex').slice(0, 6)}`.replace(/^-/, '');
}
function effectiveStatus(d) {
  if (d.status === 'archived' || d.status === 'mechanized') return d.status;
  if (d.status === 'rule') return 'rule';
  return (Number(d.seen || 0) >= 2 || d.evidence === 'device') ? 'rule' : 'clue';
}

const CATALOG_BEGIN = '<!-- pitt:catalog:begin -->';
const LEGACY_DESC = /\. PITT experience pool \(pitfalls, key paths, vertical facts\) — read this catalog before working in this domain, when switching topic, when stuck, or before declaring done; follow the `pitt` protocol skill\./;
const CATALOG_END = '<!-- pitt:catalog:end -->';

const TOPIC_MAX = 40; // doctor warns past this; split the topic in pitt.json
// pitt.json topics: "name" or { name, slug?, when? }
function topicList(meta) {
  const seen = new Set();
  return (meta.topics || []).map((x) => (typeof x === 'string' ? { name: x } : { ...x }))
    .filter((x) => x.name && !seen.has(x.name) && seen.add(x.name));
}
const topicSlug = (t) => t.slug || slug(t.name) || `t-${crypto.createHash('sha1').update(t.name).digest('hex').slice(0, 6)}`;
// --topic accepts the topic name or its slug (the topics/<slug>.md file name agents see)
function resolveTopic(dp, t) {
  const hit = topicList(domainMeta(dp)).find((x) => x.name === t || topicSlug(x) === t || slug(x.name) === t);
  return hit ? hit.name : t;
}

// ---------- domain graph ----------
// A domain may build on other domains (pitt.json "uses": ["ios-keyboard", "android"]):
// platform → sub-platform → vertical → project. Lookups read the upstream routers too,
// at most UPSTREAM_DEPTH levels up; the nearer layer wins on conflict.
const UPSTREAM_DEPTH = 2;
const usesOf = (d) => [...new Set((domainMeta(domainPath(d)).uses || []).map(normDomain).filter(Boolean))];
// [{ domain, depth, via }] breadth-first, cycle-safe; maxDepth = Infinity for the full closure
function upstream(d, maxDepth = UPSTREAM_DEPTH) {
  const start = normDomain(d); const seen = new Set([start]); const res = [];
  let frontier = [{ domain: start, depth: 0 }];
  while (frontier.length) {
    const next = [];
    for (const f of frontier) {
      if (f.depth >= maxDepth) continue;
      for (const u of usesOf(f.domain)) {
        if (seen.has(u)) continue;
        seen.add(u);
        const node = { domain: u, depth: f.depth + 1, via: f.depth ? f.domain : null };
        res.push(node); next.push(node);
      }
    }
    frontier = next;
  }
  return res;
}
// nearest domain both a and b build on (either may itself be the answer)
function commonUpstream(a, b) {
  const depths = (d) => new Map([[normDomain(d), 0], ...upstream(d, Infinity).map((x) => [x.domain, x.depth])]);
  const A = depths(a); const B = depths(b);
  let best = null;
  for (const [d, da] of A) if (B.has(d)) { const s = da + B.get(d); if (!best || s < best.s) best = { d, s }; }
  return best && best.d;
}
function findCycle(d) {
  const stack = []; const onStack = new Set(); const done = new Set();
  const visit = (x) => {
    if (onStack.has(x)) return [...stack.slice(stack.indexOf(x)), x];
    if (done.has(x)) return null;
    stack.push(x); onStack.add(x);
    for (const u of usesOf(x)) { const c = visit(u); if (c) return c; }
    stack.pop(); onStack.delete(x); done.add(x);
    return null;
  };
  return visit(normDomain(d));
}
function domainDesc(d, max = 60) {
  const { data } = parseFrontmatter(read(path.join(domainPath(d), 'SKILL.md')));
  return String(data.description || '').split(/。|\.(?:\s|$)/)[0].slice(0, max); // keep "Node.js" whole
}
// pits that were lifted leave a redirect in the old domain's pitt.json ("moved": { id: domain })
function locatePit(d, id) {
  let dom = normDomain(d);
  for (let hop = 0; hop < 8; hop++) {
    const dp = requireDomain(dom);
    const file = path.join(dp, 'pits', `${id}.md`);
    if (exists(file)) return { domain: dom, dp, file };
    const to = (domainMeta(dp).moved || {})[id];
    if (!to) break;
    dom = normDomain(to);
  }
  die(`pit not found: ${id} (in pitt-${normDomain(d)})`);
}

function catalogLine(d) {
  const t = T(); const st = effectiveStatus(d);
  if (st === 'mechanized') return `- [${d.id}] ${d.line} · ${t.mechanized} → ${d.mechanism || '?'}`;
  const ev = t[d.evidence] || d.evidence || t.guess;
  const n = Number(d.seen || 1);
  const nf = [].concat(d.not_for || []).filter(Boolean);
  return `- [${d.id}] ${d.line} · ${t[st]} · ${ev}${n > 1 ? ` · ×${n}` : ''}${nf.length ? ` · ${t.notFor}: ${nf.join('；')}` : ''}`;
}
export function reindex(dp) {
  const meta = domainMeta(dp); const t = T();
  const pits = loadPits(dp).filter((p) => effectiveStatus(p.data) !== 'archived');
  const topics = topicList(meta);
  for (const p of pits) { const tp = p.data.topic || 'misc'; if (!topics.some((x) => x.name === tp)) topics.push({ name: tp }); }
  const byTopic = new Map(topics.map((x) => [x.name, []]));
  for (const p of pits) byTopic.get(p.data.topic || 'misc').push(p.data);
  // SKILL.md is only a router; every topic's lines live in topics/<slug>.md.
  const topicsDir = path.join(dp, 'topics');
  if (exists(topicsDir)) fs.rmSync(topicsDir, { recursive: true, force: true });
  const rows = [];
  for (const tp of topics) {
    const items = byTopic.get(tp.name);
    items.sort((a, b) => (effectiveStatus(a) === 'rule' ? 0 : 1) - (effectiveStatus(b) === 'rule' ? 0 : 1) || String(a.id).localeCompare(String(b.id)));
    const f = `topics/${topicSlug(tp)}.md`;
    write(path.join(dp, f), `# ${tp.name}\n\n${t.topicHelp}\n\n${items.length ? items.map(catalogLine).join('\n') : t.noPits}\n\n${t.receipt}\n`);
    const rules = items.filter((d) => effectiveStatus(d) === 'rule').length;
    rows.push(`| ${tp.name} | ${String(tp.when || '').replace(/\|/g, '/')} | \`${f}\` · ${t.count(items.length, rules)} |`);
  }
  const parts = [t.route(pits.length), t.routeHead, ...rows];
  const ups = upstream(path.basename(dp));
  if (ups.length) {
    parts.push('', t.upHead, t.upTableHead);
    for (const u of ups) {
      const ok = exists(path.join(domainPath(u.domain), 'SKILL.md'));
      parts.push(`| pitt-${u.domain}${u.via ? ` ${t.upVia(u.via)}` : ''} | ${ok ? domainDesc(u.domain).replace(/\|/g, '/') : t.upMissing} | \`../pitt-${u.domain}/SKILL.md\` |`);
    }
  }
  const skill = path.join(dp, 'SKILL.md');
  // domains are reached through the pitt hub now; drop the old per-skill trigger sentence
  const src = read(skill).replace(LEGACY_DESC, '');
  const block = `${CATALOG_BEGIN}\n${parts.join('\n').trimEnd()}\n${CATALOG_END}`;
  const next = src.includes(CATALOG_BEGIN)
    ? src.replace(new RegExp(`${CATALOG_BEGIN}[\\s\\S]*?${CATALOG_END}`), block)
    : `${src.trimEnd()}\n\n${block}\n`;
  write(skill, next);
  return { count: pits.length, topics: topics.length };
}

// ---------- hosts ----------
function hosts() {
  const H = hostHome();
  const D = (loadConfig() || {}).dshHome || process.env.DSH_HOME || path.join(H, '.dsh');
  return {
    claude: { root: path.join(H, '.claude'), skills: path.join(H, '.claude', 'skills'), rules: path.join(H, '.claude', 'CLAUDE.md'), hooks: path.join(H, '.claude', 'settings.json'), events: ['UserPromptSubmit'] },
    codex: { root: path.join(H, '.codex'), skills: path.join(H, '.codex', 'skills'), rules: path.join(H, '.codex', 'AGENTS.md'), hooks: path.join(H, '.codex', 'hooks.json'), events: ['UserPromptSubmit'] },
    qoder: { root: path.join(H, '.qoder'), skills: path.join(H, '.qoder', 'skills'), rules: path.join(H, '.qoder', 'AGENTS.md'), hooks: path.join(H, '.qoder', 'settings.json'), events: ['UserPromptSubmit'] },
    'qoder-cn': { root: path.join(H, '.qoder-cn'), skills: path.join(H, '.qoder-cn', 'skills'), rules: path.join(H, '.qoder-cn', 'AGENTS.md'), hooks: path.join(H, '.qoder-cn', 'settings.json'), events: ['UserPromptSubmit'], experimental: true },
    // DeepSeek Harness: hooks run through its Claude Code hook bridge, mounted by a block in the
    // home patch (cordis.patch.yml). The hooks file itself is machine-local, kept under PITT_HOME.
    dsh: { root: D, skills: path.join(D, 'skills'), rules: path.join(D, 'AGENTS.md'), hooks: path.join(pittHome(), 'hosts', 'dsh-hooks.json'), mount: path.join(D, 'cordis.patch.yml'), events: ['UserPromptSubmit'] },
  };
}
function pickHosts(opt) {
  const all = hosts();
  const want = many(opt.host).flatMap((h) => h.split(','));
  if (want.length) { for (const h of want) if (!all[h]) die(`unknown host: ${h} (known: ${Object.keys(all).join(', ')})`); return want; }
  return Object.keys(all).filter((h) => exists(all[h].root));
}

const BLOCK_BEGIN = '<!-- pitt:begin -->';
const BLOCK_END = '<!-- pitt:end -->';
// ---------- hub: the one skill hosts load ----------
// Hosts load a single `pitt` skill. Its SKILL.md is generated: lookup steps + a domain table
// (or, past DOMAIN_MAX domains, a group table pointing at index/<group>.md). Domains are reached
// by path, so the host's skill list stays one entry no matter how many domains exist.
// `pitt link --pin <domain>` still mounts a domain as its own skill (own slash command).
const DOMAIN_MAX = 40;
const DESC_MAX = 1000; // Agent Skills caps description at 1024 chars
const hubDir = () => path.join(runtimeDir(), 'core', 'pitt');
const hubFile = () => path.join(hubDir(), 'SKILL.md');
const pinned = () => ((loadConfig() || {}).pinned || []).map(normDomain);
function domainRow(n) {
  const me = n.replace(/^pitt-/, ''); const ups = usesOf(me);
  return `| ${n} | ${(domainMeta(path.join(domainsDir(), n)).when || domainDesc(me, 90)).replace(/\|/g, '/')} | \`${path.join(domainsDir(), n, 'SKILL.md')}\` | ${ups.length ? ups.map((u) => `pitt-${u}`).join(', ') : '—'} |`;
}
function hubDescription(names) {
  const t = T(); let desc = t.hubDesc;
  // cut each domain blurb at a clause boundary so the description never ends mid-word
  const blurb = (d) => {
    const full = domainDesc(d, 200); if (full.length <= 48) return full;
    const cut = full.slice(0, 48); const i = Math.max(...['，', '、', ',', '；', ';', '：', ' '].map((c) => cut.lastIndexOf(c)));
    return (i > 12 ? cut.slice(0, i) : cut).replace(/[（(:：\s]+$/, '') + '…';
  };
  const parts = names.map((n) => `${n.replace(/^pitt-/, '')} (${blurb(n.replace(/^pitt-/, ''))})`);
  for (let i = 0; i < parts.length; i++) {
    const next = `${i ? '; ' : ''}${parts[i]}`;
    if ((desc + next).length > DESC_MAX - 12) { desc += `; +${parts.length - i}`; break; }
    desc += next;
  }
  return parts.length ? desc : desc.replace(/[:：]\s*$/, '');
}
export function buildHub() {
  const t = T(); const names = listDomains();
  const protocol = path.join(hubDir(), 'protocol.md');
  const idx = path.join(hubDir(), 'index');
  fs.rmSync(idx, { recursive: true, force: true });
  let table;
  if (names.length <= DOMAIN_MAX) table = [t.hubHead, ...names.map(domainRow)];
  else {
    const groups = new Map();
    for (const n of names) {
      const g = domainMeta(path.join(domainsDir(), n)).group || t.otherGroup;
      if (!groups.has(g)) groups.set(g, []); groups.get(g).push(n);
    }
    table = [t.hubGroupHelp, '', t.hubGroupHead];
    for (const [g, ns] of groups) {
      const f = `index/${slug(g) || `g-${crypto.createHash('sha1').update(g).digest('hex').slice(0, 6)}`}.md`;
      write(path.join(hubDir(), f), `# ${g}\n\n${t.hubHead}\n${ns.map(domainRow).join('\n')}\n`);
      table.push(`| ${g} | ${ns.slice(0, 8).map((n) => n.replace(/^pitt-/, '')).join(', ')}${ns.length > 8 ? ' …' : ''} | \`${f}\` · ${ns.length} |`);
    }
  }
  write(hubFile(), `---\nname: pitt\ndescription: ${JSON.stringify(hubDescription(names))}\n---\n\n${t.hubBody(names.length, protocol)}${table.join('\n')}\n`);
}
function upsertBlock(file, body) {
  const src = read(file);
  const block = `${BLOCK_BEGIN}\n${body}\n${BLOCK_END}`;
  const next = src.includes(BLOCK_BEGIN)
    ? src.replace(new RegExp(`${BLOCK_BEGIN}[\\s\\S]*?${BLOCK_END}`), block)
    : `${src.trimEnd()}${src.trim() ? '\n\n' : ''}${block}\n`;
  if (next !== src) write(file, next);
}
function removeBlock(file) {
  const src = read(file, null); if (src === null) return;
  const next = src.replace(new RegExp(`\\n*${BLOCK_BEGIN}[\\s\\S]*?${BLOCK_END}\\n?`), '\n');
  if (next !== src) write(file, next.replace(/\n{3,}$/, '\n'));
}
const HOOK_MARK = 'pitt.mjs" hook';
const hookCommand = () => `node "${path.join(runtimeDir(), 'bin', 'pitt.mjs')}" hook`;
function installHooks(file, events) {
  const cfg = readJSON(file, {});
  cfg.hooks = cfg.hooks || {};
  for (const ev of events) {
    const groups = (cfg.hooks[ev] = (cfg.hooks[ev] || []).map((g) => ({ ...g, hooks: (g.hooks || []).filter((h) => !String(h.command || '').includes(HOOK_MARK)) })).filter((g) => g.hooks.length));
    groups.push({ hooks: [{ type: 'command', command: hookCommand(), timeout: 5 }] });
  }
  writeJSON(file, cfg);
}
function hasHook(file) {
  const cfg = readJSON(file, {});
  return Object.values(cfg.hooks || {}).some((gs) => gs.some((g) => (g.hooks || []).some((x) => String(x.command || '').includes(HOOK_MARK))));
}
function removeHooks(file) {
  const cfg = readJSON(file, null); if (!cfg || !cfg.hooks) return;
  for (const ev of Object.keys(cfg.hooks)) {
    cfg.hooks[ev] = cfg.hooks[ev].map((g) => ({ ...g, hooks: (g.hooks || []).filter((h) => !String(h.command || '').includes(HOOK_MARK)) })).filter((g) => g.hooks.length);
    if (!cfg.hooks[ev].length) delete cfg.hooks[ev];
  }
  if (!Object.keys(cfg.hooks).length) delete cfg.hooks;
  writeJSON(file, cfg);
}
const MOUNT_BEGIN = '# pitt:begin';
const MOUNT_END = '# pitt:end';
function installMount(file, hooksFile) {
  const block = [
    `${MOUNT_BEGIN} (managed by \`pitt link\`: PITT's prompt nudge through DSH's Claude Code hook bridge)`,
    '- insert:',
    '  - id: pitt-hooks',
    "    name: '@deepseek-ai/dsh-hooks-claude-code'",
    '    config:',
    `      configPath: ${JSON.stringify(hooksFile)}`,
    MOUNT_END,
  ].join('\n');
  const src = read(file);
  const next = src.includes(MOUNT_BEGIN)
    ? src.replace(new RegExp(`${MOUNT_BEGIN}[\\s\\S]*?${MOUNT_END}`), block)
    : `${src.trimEnd()}${src.trim() ? '\n' : ''}${block}\n`;
  if (next !== src) write(file, next);
}
function removeMount(file) {
  const src = read(file, null); if (src === null) return;
  const next = src.replace(new RegExp(`\\n?${MOUNT_BEGIN}[\\s\\S]*?${MOUNT_END}\\n?`), '\n');
  if (next !== src) write(file, next.trim() ? next.replace(/\n{2,}$/, '\n') : '');
}
const hasMount = (file) => read(file).includes(MOUNT_BEGIN);
function symlink(target, linkPath) {
  if (exists(linkPath)) {
    const st = fs.lstatSync(linkPath);
    if (st.isSymbolicLink()) { if (fs.readlinkSync(linkPath) === target) return 'ok'; fs.unlinkSync(linkPath); }
    else return 'blocked';
  }
  fs.mkdirSync(path.dirname(linkPath), { recursive: true });
  fs.symlinkSync(target, linkPath, 'dir');
  return 'linked';
}
const ownLink = (p) => { try { return fs.lstatSync(p).isSymbolicLink() && fs.readlinkSync(p).startsWith(pittHome()); } catch { return false; } };
// hub + pinned domains linked; any other pitt-* link we own (older installs linked every domain) removed
function syncHost(H) {
  const res = [symlink(hubDir(), path.join(H.skills, 'pitt'))];
  const pins = new Set(pinned().map((d) => `pitt-${d}`));
  for (const d of listDomains()) if (pins.has(d)) res.push(symlink(path.join(domainsDir(), d), path.join(H.skills, d)));
  if (exists(H.skills)) for (const n of fs.readdirSync(H.skills)) {
    if (n.startsWith('pitt-') && !pins.has(n) && ownLink(path.join(H.skills, n))) fs.unlinkSync(path.join(H.skills, n));
  }
  upsertBlock(H.rules, T().block(hubFile()));
  return res;
}
function relinkAll() {
  const cfg = loadConfig(); if (!cfg) return;
  buildHub();
  const all = hosts();
  for (const h of cfg.hosts || []) { const H = all[h]; if (H) syncHost(H); }
}

// ---------- commands ----------
const cmds = {};

cmds.init = ({ opt }) => {
  const home = pittHome();
  fs.mkdirSync(domainsDir(), { recursive: true });
  // copy runtime so hooks/skills never depend on an npx cache path
  fs.rmSync(runtimeDir(), { recursive: true, force: true });
  for (const rel of ['bin/pitt.mjs', 'core/pitt/protocol.md', 'templates/domain.SKILL.md', 'templates/pit.md', 'package.json']) {
    const src = path.join(PKG_ROOT, rel);
    if (exists(src)) write(path.join(runtimeDir(), rel), read(src));
  }
  const cfg = loadConfig() || { version: VERSION, lang: one(opt.lang) || 'en', hosts: [], created: today() };
  if (opt.lang) cfg.lang = one(opt.lang);
  cfg.version = VERSION;
  writeJSON(configPath(), cfg);
  // machine-local files stay out of the shared pool
  const ignore = read(path.join(home, '.gitignore'));
  const missing = ['runtime/', '.DS_Store', '.hook-last', '.staging/', 'hosts/'].filter((l) => !ignore.split('\n').includes(l));
  if (missing.length) write(path.join(home, '.gitignore'), `${ignore}${ignore && !ignore.endsWith('\n') ? '\n' : ''}${missing.join('\n')}\n`);
  if (!exists(path.join(home, 'README.md'))) write(path.join(home, 'README.md'), `# My PITT pool\n\nPrivate experience pool managed by [pitt](https://github.com/). Domains live in \`domains/pitt-*\`.\n`);
  if (!exists(path.join(home, '.git'))) git(['init', '-q'], home);
  commit('pitt init');
  relinkAll();
  out(`✅ PITT home ready: ${home}`);
  out(`next: pitt new <domain> --desc "..."  then  pitt link`);
};

cmds.new = ({ pos, opt }) => {
  ensureInit();
  const d = normDomain(pos[0]); if (!d) die('usage: pitt new <domain> --desc "..." [--topics "a,b"] [--uses "ios,android"]');
  const dp = domainPath(d);
  if (exists(path.join(dp, 'SKILL.md'))) die(`already exists: pitt-${d}`);
  const desc = one(opt.desc) || `Experience pool for ${d}`;
  const list = (v) => many(v).flatMap((x) => x.split(/[,，]/)).map((s) => s.trim()).filter(Boolean);
  const topics = list(opt.topics);
  const uses = list(opt.uses).map(normDomain).filter((u) => u && u !== d);
  const tpl = read(path.join(runtimeDir(), 'templates', 'domain.SKILL.md')) || read(path.join(PKG_ROOT, 'templates', 'domain.SKILL.md'));
  write(path.join(dp, 'SKILL.md'), tpl.replace(/\{\{name\}\}/g, `pitt-${d}`).replace(/\{\{domain\}\}/g, d).replace(/\{\{description\}\}/g, desc.replace(/\n/g, ' ')));
  writeJSON(path.join(dp, 'pitt.json'), { topics, ...(uses.length ? { uses } : {}), created: today() });
  fs.mkdirSync(path.join(dp, 'pits'), { recursive: true });
  write(path.join(dp, 'pits', '.gitkeep'), '');
  reindex(dp);
  relinkAll();
  commit(`new domain pitt-${d}`);
  out(`✅ created pitt-${d} → ${dp}`);
};

cmds.add = ({ pos, opt }) => {
  ensureInit();
  const dp = requireDomain(pos[0]);
  const line = one(opt.line); const topic = opt.topic ? resolveTopic(dp, one(opt.topic)) : '';
  if (!line || !topic) die('usage: pitt add <domain> --topic <t> --line "<scene + symptom>" --applies "<preconditions>" [--id] [--evidence guess|lab|device] [--said]... [--source]... [--body-file f | --body "md"]');
  const id = slug(one(opt.id) || '') || makeId(line, topic);
  const file = path.join(dp, 'pits', `${id}.md`);
  if (exists(file)) die(`pit exists: ${id} (use: pitt seen ${normDomain(pos[0])} ${id})`);
  const evidence = one(opt.evidence) || 'guess';
  if (!['guess', 'lab', 'device'].includes(evidence)) die('--evidence must be guess|lab|device');
  if (!(one(opt.applies) || '').trim()) die(T().needApplies);
  let body = one(opt.body) || '';
  if (opt['body-file']) body = read(path.resolve(one(opt['body-file'])));
  const emptyBody = !body.trim();
  if (emptyBody) body = read(path.join(runtimeDir(), 'templates', 'pit.md')) || '## 症状\n\n## 根因\n\n## 修法\n\n## 别做\n';
  const data = { id, topic, line, status: 'clue', evidence, applies: one(opt.applies), seen: 1, created: today(), updated: today(), said: many(opt.said), sources: many(opt.source) };
  data.status = effectiveStatus(data);
  write(file, stringifyFrontmatter(data, body.endsWith('\n') ? body : body + '\n'));
  const meta = domainMeta(dp);
  if (!topicList(meta).some((x) => x.name === topic)) { meta.topics = [...(meta.topics || []), topic]; writeJSON(path.join(dp, 'pitt.json'), meta); }
  reindex(dp);
  commit(`pitt-${normDomain(pos[0])}: add ${id}`);
  const t = T();
  out(t.recorded(t[data.status], id, normDomain(pos[0]), topic));
  if (emptyBody) out(t.emptyBody(id));
};

function mutatePit(dpArg, id, fn) {
  const { dp, file } = locatePit(dpArg, id);
  const { data, body } = parseFrontmatter(read(file));
  data.id = data.id || id;
  const before = effectiveStatus(data);
  const res = fn(data) || {};
  data.updated = today();
  if (!['archived', 'mechanized'].includes(data.status)) data.status = effectiveStatus(data);
  let target = file;
  if (data.status === 'archived') { target = path.join(dp, 'archive', `${id}.md`); fs.mkdirSync(path.dirname(target), { recursive: true }); fs.unlinkSync(file); }
  write(target, stringifyFrontmatter(data, body));
  reindex(dp);
  return { data, before, after: data.status, domain: path.basename(dp).replace(/^pitt-/, ''), ...res };
}

cmds.seen = ({ pos, opt }) => {
  ensureInit();
  const [d, id] = pos; if (!id) die('usage: pitt seen <domain> <id> [--from <current domain>] [--said "..."] [--source host:session] [--evidence lab|device]');
  const from = normDomain(one(opt.from) || '');
  if (from) requireDomain(from);
  const r = mutatePit(d, id, (data) => {
    data.seen = Number(data.seen || 1) + 1;
    data.said = [...new Set([...(data.said || []), ...many(opt.said)])];
    data.sources = [...new Set([...(data.sources || []), ...many(opt.source)])];
    if (from) data.seen_in = [...new Set([...(data.seen_in || []), from])];
    const rank = { guess: 0, lab: 1, device: 2 };
    const ev = one(opt.evidence);
    if (ev && rank[ev] > (rank[data.evidence] ?? 0)) data.evidence = ev;
  });
  commit(`pitt-${r.domain}: seen ${id} (${r.data.seen})`);
  if (r.before === 'clue' && r.after === 'rule') out(T().promoted(id, r.data.seen));
  else out(T().updated(id, r.data.seen, T()[r.after] || r.after));
  // A proven pit that keeps coming back is the moment to ask whether it belongs in AGENTS.md.
  if (r.after === 'rule' && !r.data.adopt) out(T().adoptHint(r.domain, id));
  // Scope promotion: a fact, not a judgement — the pit lives in one domain and was hit in another
  // that does not build on it. Suggest the nearest common upstream; the agent decides.
  if (from && from !== r.domain && !upstream(from, Infinity).some((u) => u.domain === r.domain)) {
    const c = commonUpstream(r.domain, from);
    out(c ? T().liftHint(id, r.domain, from, c) : T().liftNoCommon(id, r.domain, from));
  }
};

cmds.lift = ({ pos, opt }) => {
  ensureInit();
  const [d, id] = pos; const to = normDomain(one(opt.to) || '');
  if (!id || !to) die('usage: pitt lift <domain> <id> --to <upstream domain> [--topic T] [--also <domain>]...');
  const src = locatePit(d, id);
  if (src.domain === to) die(`pit ${id} already lives in pitt-${to}`);
  const dst = requireDomain(to);
  const target = path.join(dst, 'pits', `${id}.md`);
  if (exists(target)) die(`pitt-${to} already has a pit ${id}`);
  const { data, body } = parseFrontmatter(read(src.file));
  data.id = data.id || id;
  if (opt.topic) data.topic = resolveTopic(dst, one(opt.topic));
  data.lifted_from = [...new Set([...(data.lifted_from || []), src.domain])];
  data.seen_in = [...new Set([...(data.seen_in || []), src.domain])];
  data.updated = today();
  write(target, stringifyFrontmatter(data, body));
  fs.unlinkSync(src.file);
  // the old domain keeps a redirect for the id, and every domain involved builds on the target
  const touched = [src.domain, ...many(opt.also).flatMap((x) => x.split(',')).map(normDomain).filter(Boolean)];
  for (const dom of touched) {
    const dp = requireDomain(dom); const meta = domainMeta(dp);
    if (dom === src.domain) meta.moved = { ...(meta.moved || {}), [id]: to };
    if (dom !== to && !upstream(dom, Infinity).some((u) => u.domain === to)) meta.uses = [...(meta.uses || []), to];
    writeJSON(path.join(dp, 'pitt.json'), meta);
  }
  const meta = domainMeta(dst);
  if (!topicList(meta).some((x) => x.name === data.topic)) { meta.topics = [...(meta.topics || []), data.topic]; writeJSON(path.join(dst, 'pitt.json'), meta); }
  for (const n of listDomains()) reindex(path.join(domainsDir(), n)); // upstream tables may change anywhere
  relinkAll();
  commit(`lift ${id}: pitt-${src.domain} → pitt-${to}`);
  out(T().lifted(id, src.domain, to));
  if (!data.adopt) out(T().adoptHint(to, id));
};

cmds.uses = ({ pos }) => {
  ensureInit();
  const [d, ...rest] = pos; const dp = requireDomain(d); const me = normDomain(d);
  if (rest.length) {
    const meta = domainMeta(dp);
    meta.uses = rest.flatMap((x) => x.split(/[,，]/)).map(normDomain).filter((u) => u && u !== me);
    if (!meta.uses.length) delete meta.uses;
    writeJSON(path.join(dp, 'pitt.json'), meta);
    const cyc = findCycle(me); if (cyc) out(`⚠️ cycle: ${cyc.map((x) => `pitt-${x}`).join(' → ')}`);
    for (const n of listDomains()) reindex(path.join(domainsDir(), n));
    relinkAll();
    commit(`pitt-${me}: uses ${(meta.uses || []).join(',') || '—'}`);
  }
  const ups = upstream(me);
  out(`pitt-${me} → ${ups.length ? ups.map((u) => `pitt-${u.domain}${u.via ? ` (via pitt-${u.via})` : ''}`).join(', ') : '—'}`);
};

cmds.mechanize = ({ pos, opt }) => {
  ensureInit();
  const [d, id] = pos; const where = one(opt.where);
  if (!id || !where) die('usage: pitt mechanize <domain> <id> --where "<file / lint / test>"');
  mutatePit(d, id, (data) => { data.status = 'mechanized'; data.mechanism = where; });
  commit(`pitt-${normDomain(d)}: mechanize ${id}`);
  out(T().mechanizedMsg(id, where));
};

// ---------- distinguish: a hit whose preconditions turned out not to match ----------
cmds.distinguish = ({ pos, opt }) => {
  ensureInit();
  const [d, id] = pos; const nf = one(opt['not-for']); const see = one(opt.see);
  if (!id || !nf) die('usage: pitt distinguish <domain> <id> --not-for "<the situation it does not fit>" [--see <sibling pit id>]');
  const r = mutatePit(d, id, (data) => {
    data.not_for = [...new Set([...[].concat(data.not_for || []), nf])];
    if (see) data.see = [...new Set([...[].concat(data.see || []), see])];
  });
  if (see) { try { mutatePit(d, see, (data) => { data.see = [...new Set([...[].concat(data.see || []), id])]; }); } catch { /* sibling may live elsewhere */ } }
  commit(`pitt-${r.domain}: distinguish ${id}`);
  out(T().distinguished(id, nf, see));
};

// ---------- adopt: a pit broad enough to become a standing rule in AGENTS.md ----------
// The agent judges and asks; this command only writes after the user said yes (or records a no).
const RULES_BEGIN = '<!-- pitt:rules:begin -->';
const RULES_END = '<!-- pitt:rules:end -->';
function projectRulesFile(cwd = process.cwd()) {
  const root = (git(['rev-parse', '--show-toplevel'], cwd) || '').trim() || cwd;
  for (const f of ['AGENTS.md', 'CLAUDE.md']) if (exists(path.join(root, f))) return path.join(root, f);
  return path.join(root, 'AGENTS.md');
}
function upsertRule(file, tag, line) {
  const src = read(file);
  const m = src.match(new RegExp(`${RULES_BEGIN}\\n([\\s\\S]*?)${RULES_END}`));
  const keep = m ? m[1].split('\n').filter((l) => l.startsWith('- ') && !l.endsWith(`(${tag})`)) : [];
  const block = `${RULES_BEGIN}\n${T().rulesHead}\n\n${[...keep, `- ${line} (${tag})`].join('\n')}\n${RULES_END}`;
  const next = m ? src.replace(m[0], block) : `${src.trimEnd()}${src.trim() ? '\n\n' : ''}${block}\n`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  write(file, next);
}
cmds.adopt = ({ pos, opt }) => {
  ensureInit();
  const [d, id] = pos;
  const usage = 'usage: pitt adopt <domain> <id> --to project|hosts|<host>|<file> --rule "<one standing sentence>"\n       pitt adopt <domain> <id> --declined';
  if (!id) die(usage);
  if (opt.declined) {
    const r = mutatePit(d, id, (data) => { data.adopt = 'declined'; });
    commit(`pitt-${r.domain}: adopt declined ${id}`);
    return out(T().adoptDeclined(id));
  }
  const rule = one(opt.rule); const to = many(opt.to).flatMap((x) => x.split(','));
  if (!rule || !to.length) die(usage);
  const all = hosts(); const cfg = loadConfig(); const files = []; let global = false;
  for (const t of to) {
    if (t === 'project') files.push(projectRulesFile());
    else if (t === 'hosts') { global = true; for (const h of cfg.hosts || []) if (all[h]) files.push(all[h].rules); }
    else if (all[t]) files.push(all[t].rules);
    else files.push(path.resolve(t));
  }
  if (!files.length) die('no target: no linked hosts (run pitt link) and no file given');
  const { domain } = locatePit(d, id);
  for (const f of [...new Set(files)]) upsertRule(f, `pitt-${domain}/${id}`, rule);
  // Written into every linked host's global instructions = enforced everywhere, so the catalog keeps a pointer.
  // A project file only covers that repo; the pit stays live for the domain's other repos.
  const r = mutatePit(d, id, (data) => {
    data.adopt = [...new Set([...(Array.isArray(data.adopt) ? data.adopt : []), ...files])];
    if (global) { data.status = 'mechanized'; data.mechanism = 'AGENTS.md (hosts)'; }
  });
  commit(`pitt-${r.domain}: adopt ${id}`);
  out(T().adopted(id, [...new Set(files)]));
};

cmds.archive = ({ pos, opt }) => {
  ensureInit();
  const [d, id] = pos; if (!id) die('usage: pitt archive <domain> <id> --why "..."');
  mutatePit(d, id, (data) => { data.status = 'archived'; data.archived_why = one(opt.why) || ''; });
  commit(`pitt-${normDomain(d)}: archive ${id}`);
  out(T().archivedMsg(id));
};

cmds.reindex = ({ pos }) => {
  ensureInit();
  const ds = pos.length ? pos.map((d) => requireDomain(d)) : listDomains().map((n) => path.join(domainsDir(), n));
  for (const dp of ds) { const r = reindex(dp); out(`↻ ${path.basename(dp)}: ${r.count} pits, ${r.topics} topics`); }
  relinkAll();
  commit('reindex');
};

cmds.link = ({ opt }) => {
  ensureInit();
  const cfg = loadConfig();
  if (opt['dsh-home']) { cfg.dshHome = path.resolve(one(opt['dsh-home'])); writeJSON(configPath(), cfg); }
  const all = hosts();
  const chosen = pickHosts(opt);
  if (!chosen.length) die('no supported host found (looked for ~/.claude, ~/.codex, ~/.qoder, ~/.qoder-cn, $DSH_HOME or ~/.dsh); pass --host');
  const list = (v) => many(v).flatMap((x) => String(x).split(',')).map(normDomain).filter(Boolean);
  if (opt.pin || opt.unpin) {
    const drop = new Set(list(opt.unpin));
    for (const d of list(opt.pin)) requireDomain(d);
    cfg.pinned = [...new Set([...(cfg.pinned || []), ...list(opt.pin)])].filter((d) => !drop.has(d));
    writeJSON(configPath(), cfg);
  }
  buildHub();
  for (const h of chosen) {
    const H = all[h];
    const res = syncHost(H);
    // re-linking keeps a host's earlier --no-hooks choice unless --hooks is passed
    const noHook = opt['no-hooks'] || (!opt.hooks && cfg.hosts.includes(h) && (cfg.noHooks || []).includes(h));
    cfg.noHooks = (cfg.noHooks || []).filter((x) => x !== h);
    if (!noHook) { installHooks(H.hooks, H.events); if (H.mount) installMount(H.mount, H.hooks); }
    else { removeHooks(H.hooks); if (H.mount) removeMount(H.mount); cfg.noHooks.push(h); }
    if (!cfg.hosts.includes(h)) cfg.hosts.push(h);
    const blocked = res.filter((x) => x === 'blocked').length;
    const pins = (cfg.pinned || []).length ? ` (+ pinned: ${cfg.pinned.map((d) => `pitt-${d}`).join(', ')})` : '';
    out(`🔗 ${h}${H.experimental ? ' (experimental)' : ''}: skill pitt${pins} → ${H.skills} · rules → ${H.rules}${noHook ? ' · hooks off' : ` · hooks → ${H.mount || H.hooks}`}${blocked ? ` · ⚠️ ${blocked} name clash(es) left untouched` : ''}`);
  }
  writeJSON(configPath(), cfg);
};

cmds.unlink = ({ opt }) => {
  const cfg = loadConfig() || { hosts: [] }; const all = hosts();
  const chosen = many(opt.host).flatMap((h) => h.split(',')).length ? pickHosts(opt) : cfg.hosts;
  for (const h of chosen) {
    const H = all[h]; if (!H) continue;
    if (exists(H.skills)) for (const n of fs.readdirSync(H.skills)) {
      const p = path.join(H.skills, n);
      if ((n === 'pitt' || n.startsWith('pitt-')) && fs.lstatSync(p).isSymbolicLink() && fs.readlinkSync(p).startsWith(pittHome())) fs.unlinkSync(p);
    }
    removeBlock(H.rules); removeHooks(H.hooks); if (H.mount) removeMount(H.mount);
    cfg.hosts = cfg.hosts.filter((x) => x !== h);
    cfg.noHooks = (cfg.noHooks || []).filter((x) => x !== h);
    out(`✂️ ${h}: unlinked`);
  }
  if (exists(configPath())) writeJSON(configPath(), cfg);
};

cmds.status = () => {
  const cfg = loadConfig();
  if (!cfg) { out(`PITT not initialised (home: ${pittHome()}). Run: pitt init`); return; }
  out(`PITT ${VERSION} · home ${pittHome()} · hosts: ${(cfg.hosts || []).join(', ') || '—'}`);
  for (const n of listDomains()) {
    const pits = loadPits(path.join(domainsDir(), n), { archived: true });
    const c = { rule: 0, clue: 0, mechanized: 0, archived: 0 };
    for (const p of pits) c[effectiveStatus(p.data)]++;
    out(`- ${n}: ${c.rule} rule · ${c.clue} clue · ${c.mechanized} mechanized · ${c.archived} archived`);
  }
};

cmds.doctor = () => {
  const cfg = loadConfig(); const all = hosts(); let bad = 0;
  const say = (ok, msg) => { if (!ok) bad++; out(`${ok ? '✅' : '❌'} ${msg}`); };
  say(!!cfg, `config ${configPath()}`);
  if (!cfg) return process.exit(1);
  say(exists(path.join(runtimeDir(), 'bin', 'pitt.mjs')), 'runtime copied');
  const hub = parseFrontmatter(read(hubFile())).data;
  say(hub.name === 'pitt' && String(hub.description || '').length <= 1024, `hub ${hubFile()} (description ${String(hub.description || '').length}/1024 chars)`);
  if (listDomains().length > DOMAIN_MAX && !listDomains().some((n) => domainMeta(path.join(domainsDir(), n)).group)) out(`⚠️ ${listDomains().length} domains: set "group" in their pitt.json so the hub splits into index/<group>.md`);
  for (const h of cfg.hosts || []) {
    const H = all[h];
    const link = path.join(H.skills, 'pitt');
    say(ownLink(link) && exists(path.join(link, 'SKILL.md')), `${h}: pitt skill linked`);
    for (const d of pinned()) say(exists(path.join(H.skills, `pitt-${d}`)), `${h}: pinned pitt-${d} linked`);
    const stray = exists(H.skills) ? fs.readdirSync(H.skills).filter((n) => n.startsWith('pitt-') && !pinned().includes(n.slice(5)) && ownLink(path.join(H.skills, n))) : [];
    if (stray.length) say(false, `${h}: ${stray.join(', ')} linked as separate skills (run: pitt link)`);
    say(read(H.rules).includes(BLOCK_BEGIN), `${h}: entry rule in ${H.rules}`);
    if ((cfg.noHooks || []).includes(h)) out(`➖ ${h}: hooks disabled`);
    else say(hasHook(H.hooks) && (!H.mount || hasMount(H.mount)), `${h}: hook in ${H.mount || H.hooks}`);
  }
  const last = read(path.join(pittHome(), '.hook-last')).trim();
  out(last ? `ℹ️ hook last fired: ${last}` : 'ℹ️ hook has not fired yet');
  for (const n of listDomains()) {
    const dp = path.join(domainsDir(), n);
    for (const p of loadPits(dp)) {
      const d = p.data;
      if (!d.line || !d.topic) say(false, `${n}/${d.id}: missing line/topic`);
      if (d.line && d.line.length > 140) say(false, `${n}/${d.id}: catalog line too long (${d.line.length})`);
    }
    const me = n.replace(/^pitt-/, '');
    for (const u of usesOf(me)) say(exists(path.join(domainPath(u), 'SKILL.md')), `${n}: upstream pitt-${u} exists`);
    const cyc = findCycle(me); if (cyc) say(false, `${n}: upstream cycle ${cyc.map((x) => `pitt-${x}`).join(' → ')}`);
    const far = upstream(me, Infinity).filter((u) => u.depth > UPSTREAM_DEPTH);
    if (far.length) out(`⚠️ ${n}: ${far.map((u) => `pitt-${u.domain}`).join(', ')} sit more than ${UPSTREAM_DEPTH} levels up and are not read on lookup; add them to "uses" directly if they matter`);
    const td = path.join(dp, 'topics');
    for (const f of exists(td) ? fs.readdirSync(td).filter((f) => f.endsWith('.md')) : []) {
      const lines = (read(path.join(td, f)).match(/^- \[/gm) || []).length;
      say(lines <= TOPIC_MAX, `${n}/topics/${f}: ${lines} lines${lines > TOPIC_MAX ? ' — split this topic in pitt.json' : ''}`);
    }
    const live = loadPits(dp).filter((p) => effectiveStatus(p.data) !== 'archived');
    const noApplies = live.filter((p) => !String(p.data.applies || '').trim()).map((p) => p.data.id);
    if (noApplies.length) out(`⚠️ ${n}: no applies (premises), so hits can't be checked — ${noApplies.join(', ')}`);
    const noBody = live.filter((p) => !p.body.replace(/^#+.*$/gm, '').trim()).map((p) => p.data.id);
    if (noBody.length) out(`⚠️ ${n}: empty body — ${noBody.join(', ')}`);
  }
  process.exit(bad ? 1 : 0);
};

cmds.harvest = ({ pos }) => {
  // Read-only inventory of legacy experience files. An agent reads them and calls `pitt add`.
  const roots = pos.length ? pos.map((p) => path.resolve(p)) : [process.cwd()];
  const hits = [];
  const NAMES = /^(\.autodev|\.auto-dev|CLAUDE\.md|AGENTS\.md|Agent\.md|GEMINI\.md|\.cursorrules|postmortem\.md|memory\.json|project-memory\.json|project-domain\.md|incidents\.md)$/;
  const SKIP = new Set(['node_modules', '.git', 'dist', 'build', '.venv', 'venv', '__pycache__', 'Pods', 'DerivedData']);
  const walk = (dir, depth) => {
    if (depth > 4) return;
    let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      const p = path.join(dir, e.name);
      if (NAMES.test(e.name)) {
        if (e.isDirectory()) { for (const f of fs.readdirSync(p)) { const fp = path.join(p, f); const st = fs.statSync(fp); if (st.isFile() && st.size > 0) hits.push([fp, st]); } }
        else { const st = fs.statSync(p); if (st.size > 0) hits.push([p, st]); }
      } else if (e.isDirectory() && !SKIP.has(e.name) && !(e.name.startsWith('.') && depth > 0)) walk(p, depth + 1);
    }
  };
  for (const r of roots) walk(r, 0);
  const proj = path.join(hostHome(), '.claude', 'projects');
  if (exists(proj)) for (const d of fs.readdirSync(proj)) {
    const m = path.join(proj, d, 'memory'); if (!exists(m)) continue;
    for (const f of fs.readdirSync(m)) if (f.endsWith('.md') && f !== 'MEMORY.md') { const fp = path.join(m, f); hits.push([fp, fs.statSync(fp)]); }
  }
  out(`# PITT harvest inventory (${hits.length} files)\n`);
  for (const [p, st] of hits) out(`- ${p} · ${(st.size / 1024).toFixed(1)}KB · ${st.mtime.toISOString().slice(0, 10)}`);
  out('\nFor each file: keep only domain facts / pitfalls a strong model could not derive; one `pitt add` per pit; catalog line = scene + symptom; never copy agent-behaviour advice. Source files stay untouched.');
};

// Hook entrypoint: reads host JSON on stdin, prints a tiny nudge or nothing. Always fail-open.
// bare 又 also means "moreover / in turn" (纵向又是新的横向); only count it next to a failure or a repeat
const TRIGGER = /(又(出|错|坏|乱|不|没|来|犯|踩|卡|报|崩|挂|闪|变|回|写|忘|漏|丢|掉|糊|歪|偏|弄|搞|改|跑|是(这|那|同))|还是不|还是这样|还是有|我说过|说过了|讲过了|之前.{0,6}(说|提|修|踩|遇)|上次|老问题|再次出现|同样的问题|怎么又|又来了|继承.{0,4}(经验|对话|会话)|\bagain\b|\bstill (broken|wrong|failing|not)\b|i (already )?told you|same (issue|problem|bug)|last time)/i;
const MACHINE_TURN = /<agent-message|<task-notification|\[SYSTEM NOTIFICATION|<system-reminder>|Another Claude session sent a message/;
cmds.hook = async () => {
  try {
    const chunks = []; for await (const c of process.stdin) chunks.push(c);
    const input = JSON.parse(Buffer.concat(chunks).toString() || '{}');
    const ev = input.hook_event_name || input.hookEventName || 'UserPromptSubmit';
    try { fs.writeFileSync(path.join(pittHome(), '.hook-last'), `${new Date().toISOString()} ${ev} ${input.cwd || ''}\n`); } catch {}
    if (ev !== 'UserPromptSubmit') return;
    if (!listDomains().length) return;
    const prompt = String(input.prompt || input.user_prompt || '');
    // Ignore machine-delivered turns (sub-agent hand-backs, task notifications) and
    // look only at the head of long pastes, where the user's own words usually are.
    if (MACHINE_TURN.test(prompt.slice(0, 300))) return;
    if (!TRIGGER.test(prompt.slice(0, 400))) return;
    out(JSON.stringify({ hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: T().nudge } }));
  } catch { /* fail-open */ }
};

cmds.version = () => out(VERSION);
cmds.help = () => out(`pitt ${VERSION} — portable pitfall & domain-experience pool for coding agents

  pitt init [--lang zh|en]            create ~/.pitt (or $PITT_HOME), git repo, runtime copy
  pitt new <domain> --desc "..." [--topics "a,b"] [--uses "ios,android"]
  pitt uses <domain> [a,b]            show / set the domains this one builds on
  pitt link [--host claude,codex,qoder,qoder-cn,dsh] [--no-hooks] [--dsh-home dir]
                    [--pin a,b] [--unpin a,b]   also mount a domain as its own skill
                    [--hooks]   turn hooks back on for a host linked with --no-hooks
  pitt unlink [--host ...]
  pitt add <domain> --topic T --line "scene + symptom" --applies "preconditions" [--id]
                    [--evidence guess|lab|device] [--said "user words"]... [--source host:session]... [--body-file f]
  pitt seen <domain> <id> [--from <current domain>] [--said] [--source] [--evidence]
                    (clue → rule at 2; hit from another domain → suggests a lift)
  pitt lift <domain> <id> --to <upstream> [--topic T] [--also <domain>]   move a pit up the graph
  pitt mechanize <domain> <id> --where "engine/lint/test"
  pitt distinguish <domain> <id> --not-for "..." [--see <sibling id>]   a hit that did not fit
  pitt adopt <domain> <id> --to project|hosts|<host>|<file> --rule "..."   after the user approved
  pitt adopt <domain> <id> --declined                                      user said no; never ask again
  pitt archive <domain> <id> --why "..."
  pitt reindex [domain]      rebuild catalogs from pits/*.md
  pitt status | doctor
  pitt harvest [dir...]      list legacy experience files to migrate (read-only)`);

function ensureInit() { if (!loadConfig()) die(`not initialised (home: ${pittHome()}). Run: pitt init`); }

// ---------- main ----------
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(SELF)) {
  const [cmd = 'help', ...rest] = process.argv.slice(2);
  const fn = cmds[cmd] || (cmd === '-v' || cmd === '--version' ? cmds.version : cmd === '-h' || cmd === '--help' ? cmds.help : null);
  if (!fn) die(`unknown command: ${cmd}\n` + 'run: pitt help');
  await fn(parseArgs(rest));
}
