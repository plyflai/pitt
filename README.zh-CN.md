# PITT

**让你所有的编程 Agent 共用一个坑池。**

模型已经强到不需要一步步的护栏了。它还缺的，是任何模型都没训练过的东西：*你的*平台、*你的*垂直领域、*你的*工具链上的坑。PITT 用纯 markdown + git 保存这些经验，你用的每个 Agent——Claude Code、Codex、Qoder、DeepSeek Harness——读的都是同一个池子。

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

[English](./README.md) · **简体中文**

```
> 我在做一个 iOS 笔记 App，真机跑 UI 自动化一直报
> Timed out while enabling automation mode，是不是手机锁屏了？

🕳️ PITT 查找 · pitt-ios › 真机与自动化
- 原因: 开工（笔记 App 没有专门的领域，查的是平台层）

🧾 PITT 命中
- [ios-xcuitest-automation-timeout] iPhone 真机 UI 自动化起不来 … → 本次: 直接对上
- 证据: 真机 · 任何 iOS App 的真机 XCUITest · 4 次
- 前提对照: 相同 真机 XCUITest · 不同 无实质差异 → 直接用

不是锁屏。xcodebuild 启动时没带 DYLD_LIBRARY_PATH，测试程序是用自己的身份
去认证的，不是用 Xcode 的身份 …
```

这个坑是在一个键盘项目里、另一个仓库、另一个 Agent 上踩出来的，笔记 App 直接用上了。

## 为什么不直接 vibe coding

### 1. 经验跟着领域走，不跟着仓库走
- **Vibe coding：** 一个仓库学到的东西留在那个仓库的笔记里，下一个仓库从零开始。
- **PITT：** 一个领域一个池子。同一领域的每个仓库，第一天就能读到。

### 2. 换 Agent，记忆还在
- **Vibe coding：** 每个工具有自己的记忆格式，一换工具经验就没了。
- **PITT：** 同一份 markdown 同时接进 Claude Code、Codex、Qoder 和 DeepSeek Harness。

### 3. 有横向，也有纵向
- **Vibe coding：** 记在某个 App 下面的 iOS 经验，到下一个 iOS App 就看不到了。
- **PITT：** 领域连成一张图（`你的 App ⇢ ios-keyboard ⇢ ios`）。一条经验在第二个领域又出现，就搬到两者共同的上一层。

### 4. 靠阅读，不靠检索
- **Vibe coding：** 向量库猜哪些相关，每一轮都往对话里塞。
- **PITT：** Agent 读一份很短的目录，自己挑。没有索引，没有向量；每个坑都是一个能打开、能改的文件。

### 5. 看得见它在工作
- **Vibe coding：** 你永远不知道记忆有没有被用上。
- **PITT：** 🕳️ 查找、🧾 命中、📝 记录、⬆️ 晋升，回执直接出现在对话里。

### 6. 可信度要靠挣
- **Vibe coding：** 随口一句话就成了永久规则。
- **PITT：** 新坑只是线索；再出现一次，或者真机证实了，才升成规则；修进代码或 lint 以后，只留一行指针。

## 安装

需要 Node 18+，没有任何依赖。

```bash
npx pitt-kit init --lang zh   # 建 ~/.pitt，一个私有 git 仓库（可用 PITT_HOME 改位置）
npx pitt-kit new my-domain --desc "这个领域管什么" --topics "构建,布局,发布"
npx pitt-kit link             # 找到本机装了的 Agent，把它们接上
```

也可以 `npm i -g pitt-kit`，之后直接用 `pitt …`。`--lang zh` 让目录和回执用中文。

`pitt link` 对每个 Agent 做三处改动，都有标记、都能撤销：

1. 只把一个 skill（`pitt`）软链进 Agent 的 skills 目录。不管有多少领域，Agent 看到的都只有这一个，领域列在它里面（想要某个领域的斜杠命令，用 `--pin <领域>` 单独挂）；
2. 在 Agent 的全局说明（`CLAUDE.md`、`AGENTS.md`）里，`<!-- pitt:begin -->` 和 `<!-- pitt:end -->` 之间加一小段入口规则；
3. 加一个提示词 hook：你说“又错了”“还是不行”“我说过了”这类话时，提醒 Agent 一句。它从不往对话里塞经验内容。

`pitt unlink` 只撤掉这三处。

| Agent | 状态 |
| --- | --- |
| Claude Code | 已验证：skills、入口规则、hook，用真实说法重放过 |
| DeepSeek Harness | 在 0.2.x 上验证过，hook 走它自带的 Claude Code hook 桥；接好后要重启实例 |
| Codex CLI | 已验证：skill 和入口规则（用真实说法测过，查找并命中）；新 hook 要先在 Codex 里点一次信任才会运行 |
| Qoder CLI | 已支持：skill、入口规则和 hook 都装在 Qoder 文档规定的位置 |
| Qoder CN 桌面版 | 已验证：skill 和入口规则（新对话里看到它自己去查）；不装 hook |
| 其他能加载 Agent Skills 的工具 | 手动把 `~/.pitt/runtime/core/pitt` 软链进它的 skills 目录 |

细节见 [adapters/README.md](adapters/README.md)。

### 用示例试一下

```bash
git clone https://github.com/plyflai/pitt.git
cp -R pitt/examples/pitt-ios ~/.pitt/domains/
pitt reindex && pitt link
```

在任意目录开一个新对话，问一句 iPhone 真机 UI 测试跑不起来的问题。

## 平时怎么用

不用手动操作 PITT，协议会告诉 Agent 什么时候查、什么时候记：

| 什么时候 | Agent 做什么 |
| --- | --- |
| 在某个领域开工、换话题、同一问题第二次失败、你说“又”、准备说“完成”之前 | 读目录，输出 `🕳️ 查找` 和 `🧾 命中` 或 `未命中` |
| 你纠正了它、失败两次后修好、真机或截图确认修好 | `pitt add` → `📝 记录` |
| 同一个坑又出现 | `pitt seen` → 第二次时 `⬆️ 线索 → 规则` |
| 坑在一个不以它为上游的领域里被遇到 | `⤴️ 可上提` → `pitt lift` 把它往上搬 |
| 命中的坑看着像，前提却对不上 | `🔀 区分` → `pitt distinguish` 在目录行旁记下“不适用: …” |
| 修法已经写进引擎、lint 或测试 | `pitt mechanize` → 目录里只留一行指针 |
| 一条已证实的坑对整个项目、或所有项目的每个任务都成立 | 先用 `🧭` 问你；你同意后，`pitt adopt` 把一句话写进项目或宿主的 `AGENTS.md` |

想自己记，直接说就行：“把这个记进 PITT”，或者像平时一样纠正它。`pitt link` 之前就开着的对话不会自己去查，提醒它一次：“先用 pitt-ios 查一下，之后按 PITT 协议走”。

对 Agent 行为的意见（比如“别老让我确认”）不属于这里，写进 Agent 的全局说明。

## 原理

```
pitt/SKILL.md                      宿主唯一加载的 skill：怎么查 + 领域表
                                   （自动生成；超过 40 个领域按分组拆成 index/<分组>.md）
~/.pitt/domains/pitt-ios/
├── SKILL.md          路由：每个主题一行，写“什么时候来”
├── topics/device.md  目录：每个坑一行，写它什么时候会咬人（场景 + 症状）
└── pits/<id>.md      坑本身：症状 · 根因 · 修法 · 别做
```

查一次只读领域表、路由（约 2KB）、一两个主题目录，再打开对得上的 1–3 个坑。每一层都由 `pitt reindex` 生成，所以第 801 个坑、第 50 个领域，都不会让每次对话都加载的部分超过一段 skill 描述。目录行用人们踩到这个问题时的说法写，也就是用户原话加上技术术语，从不写修法。有人用新的说法描述一个已知的坑时，`pitt seen --said` 会把这个说法补进去，所以越用越容易命中。

一个坑长这样：

```markdown
---
id: ios-xcuitest-cert-untrusted
topic: 真机与自动化
line: iPhone 真机跑 UI 测试（XCUITest）报 Developer App Certificate is not trusted，主 App 却能打开
status: rule            # clue | rule | mechanized | archived
evidence: device        # guess | lab | device
applies: 任何 iOS App 的真机 XCUITest
seen: 2
said: [测试 App 在手机上打不开]
sources: [claude:1a2b3c4d]
---
## 症状
## 根因
## 修法
## 别做
```

证据等级不许往高标：Agent 没有亲自复现的纠正，一律记成 `guess`。规则来自复现或真机，不来自一句说得很肯定的话。

同一个词不等于同一件事。`applies` 必填，写这条经验成立的**实质前提**：对象是什么、在哪一层、怎么缩放或运行、平台与版本。每次命中都要输出一行“前提对照”，把这些前提和当前情况逐条比；只要有实质不同，这条只当类比，不当规则。发现某条坑看着像、其实不适用时，`pitt distinguish` 记下 `not_for`，下一个 Agent 在目录里就能看到边界。

## 横向与纵向：领域依赖图

经验的适用范围有宽有窄。“iPhone 真机 UI 自动化超时”是所有 iOS App 都会踩的；“键盘扩展超过约 77MB 就闪退”是所有 iOS 键盘都会踩的；“皮肤的候选栏不跟随暗夜模式”只有一个产品会踩。所以领域连成一张图：

```
pitt-ime-skin   ⇢ pitt-ios-keyboard ⇢ pitt-ios
pitt-my-ime     ⇢ pitt-ios-keyboard
pitt-my-backend ⇢ pitt-node
```

- 在 `pitt.json` 里用 `"uses"` 声明上游。每个领域的路由末尾会生成一节“上游经验”，最多往上两层，所以在产品领域里查找，也能查到它的平台层。上下冲突时，离当前近的那层说了算。
- 新坑一律记在当前、最具体的领域。适用多宽靠复现来定：`pitt seen <坑所在领域> <id> --from <当前领域>` 发现这条坑是在一个不以它为上游的领域里遇到的，就提示 `⤴️ 可上提 → <共同上游>`。`pitt lift` 把它搬过去，给旧编号留一个跳转，并把相关领域接到这个上游上。
- 上游领域在第一次有坑需要上提时才建，不预先摆一排等着填的空架子。只属于一个仓库或一台机器的领域，作为图的最下层也没问题。

## 命令

```
pitt init [--lang en|zh]
pitt new <domain> --desc "..." [--topics "a,b"] [--uses "ios,android"]
pitt uses <domain> [a,b]                查看 / 设置这个领域的上游
pitt link [--host claude,codex,qoder,qoder-cn,dsh] [--no-hooks] [--dsh-home dir]
          [--pin a,b] [--unpin a,b]     把某个领域另外挂成独立 skill
pitt unlink [--host ...]
pitt add <domain> --topic T --line "场景 + 症状" --applies "实质前提"
         [--id] [--evidence guess|lab|device] [--said "用户原话"]... [--source host:session]... [--body-file f]
pitt seen <domain> <id> [--from <当前领域>] [--said] [--source] [--evidence]
pitt lift <domain> <id> --to <上游> [--topic T] [--also <domain>]
pitt distinguish <domain> <id> --not-for "..." [--see <兄弟坑>]
pitt mechanize <domain> <id> --where "lint.py:rule"
pitt adopt <domain> <id> --to project|hosts --rule "..."   只在你同意后
pitt adopt <domain> <id> --declined                        以后不再问这条
pitt archive <domain> <id> --why "..."
pitt reindex [domain] · pitt status · pitt doctor
pitt harvest [dir...]                   列出可迁移的旧笔记（.autodev、CLAUDE.md、memory …）
```

## 共享经验池

`~/.pitt` 就是一个普通的 git 仓库，每次改动都是一次提交。推到私有远程仓库，就能在多台机器之间或团队里共享。领域只是文件夹，单个领域也可以作为公开 skill 发布，[examples/pitt-ios](examples/pitt-ios) 就是这样一个例子。

## 和 dsh-auto-dev 一起用

[dsh-auto-dev](https://github.com/plyflai/dsh-auto-dev) 给每个项目记一份事故记录，没写下教训之前不让交付修复。装了 PITT 以后，同一领域别的项目也会踩的教训可以改用 `pitt add` 记，同样算数：项目留下自己的经过，领域留下这个坑。

## 设计取舍

- **不用向量库。** 开发经验数量不多（每个领域几十到一两百条），记错的代价却很高。模型读一份写得好的目录，比相似度检索更准，而且你能逐条审。
- **hook 只提醒。** 每一轮都塞检索结果，又贵又常常塞错。读什么由模型决定，hook 只保证“这事以前遇到过”的那一刻不会被跳过。
- **出错也不挡路。** PITT 坏了或者没装，hook 什么都不输出，Agent 照常工作。
- **借鉴了 EverMind / EverOS：** markdown 是唯一真源、宿主适配层要薄、渐进式披露、只晋升反复出现的东西。

## License

MIT
