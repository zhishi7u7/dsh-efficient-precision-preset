# dsh-efficient-precision-preset · 高效精准模式

给 DeepSeek Harness 增加一个 Agent 预设 **高效精准**（预设 id：`efficient-precision`）。

把「模式：高效精准」的完整规范固化进该预设的系统提示词：用最少的有效思考得到可靠答案，压缩无效过程，但不牺牲判断质量、审美水准与代码正确性。

![高效精准模式界面与效果示意](docs/preview.png)

## 设计依据与参考论文

本模式把「高效推理」研究中的共识整理为可执行的提示词约定，并非对某一篇论文的逐条复刻。主要参考以下 6 篇论文：

| 论文 | 核心结论 | 对应到本模式的约定 |
| --- | --- | --- |
| [Chain-of-Thought Prompting Elicits Reasoning in Large Language Models](https://arxiv.org/abs/2201.11903)（Wei 等，NeurIPS 2022） | 生成中间推理步骤能显著提升复杂任务表现 | **质量底线**：必要推理与关键依据不可压缩，只压过程冗余 |
| [The Impact of Reasoning Step Length on Large Language Models](https://arxiv.org/abs/2401.04925)（Jin 等，Findings of ACL 2024） | 推理步数的收益取决于任务难度：简单任务所需步骤少，复杂任务需要更长推理序列 | **自适应投入**：事实问答直给结论，复杂推理才展开完整思考；遇高难度或正确性风险时自动回升 |
| [s1: Simple test-time scaling](https://arxiv.org/abs/2501.19393)（Muennighoff 等，2025） | 用 budget forcing 强制终止或延长思考过程，可显式控制测试时计算量 | **压缩协议**：「压缩 / 压缩 1 / 2 / 3」按 C1–C3 档位控制输出长度 |
| [CoT-Valve: Length-Compressible Chain-of-Thought Tuning](https://arxiv.org/abs/2502.09601)（Ma 等，ACL 2025） | 同一模型可按任务难度弹性压缩推理链；GSM8K 上推理链从 741 降至 225 token，准确率仅从 95.07% 变为 94.92% | **一次成型**：压缩冗余 steps 而不牺牲质量，简单任务少步、难题保留足够步数 |
| [TokenSkip: Controllable Chain-of-Thought Compression in LLMs](https://arxiv.org/abs/2502.12067)（Xia 等，EMNLP 2025） | CoT 中 token 对推理的贡献不均，跳过低重要 token 可减少 40% 推理 token，性能下降不到 0.4% | **行为约束而非死字数**：删去复述、套话与绕路，保留推进答案所需的关键信息 |
| [Stop Overthinking: A Survey on Efficient Reasoning for Large Language Models](https://arxiv.org/abs/2503.16419)（Sui 等，TMLR 2025） | 系统梳理「过度思考」现象，并将输入提示层面的长度控制列为高效推理的重要方向 | **总体框架**：以提示词约定而非改模型、改计费的方式实现高效推理 |

## 它做了什么

- **完整模式规范**：预设的 `persona.suffix` 完整写入「目标 / 思考纪律 / 质量底线 / 软件项目 Git 约定 / 压缩协议 / 输出」六节，包含「压缩 / 压缩 1 / 2 / 3」档位与「已保留必要校验」回升规则。
- **软件项目 Git 约定**：识别为软件项目时自动进入 git 模式，每次修改代码后按本次改动做本地 `git add` + `git commit`；只提交、不推送，只有用户明确说「上传 / 推送 / push」时才 push。
- **收尾强化**：`efficient-precision-directive` 行（仅挂载在该预设下）在每一步 `agent/pre-step` 的人类提示词之后追加一条简短的 user 消息，让模型最后读到执行提醒；工具结果步骤不追加；提示词已包含「高效精准」时不重复追加。
- **每 3 次对话自动压缩**：`efficient-precision-auto-compact` 行统计本预设下每个会话的人类消息数，每满 3 条在 Agent 回到空闲后自动执行官方 `/compact` 命令（走 `ctx.commands.execute` 与官方 `command/run` / `command/done` 生命周期，不直接调用隔离的压缩引擎），计数归零并循环。可通过该行的 `config.every` 调整间隔；压缩失败（如 Agent 忙）记一条警告，不影响对话。仅对本预设生效，且只在本预设内存在 `/compact` 命令时执行。
- **完整工具面**：基于内置 `standard` 预设复制，保留全部工具、读取上限与压缩配置，不因求快砍掉检索、子代理、todo 或 skill 能力。
- **只作用于本预设**：不向其他预设（standard / minimal / ptc / frugal）注入任何指令，切换回其他模式即完全恢复默认行为。

## 安装

本包是普通的 DSH 组合包（bundle），无需构建、无第三方依赖。

### 方式一：插件页（推荐）

1. 打开 DeepSeek Harness → 侧栏 **插件** → **添加插件** → 选择本地目录。
2. 目录填本仓库克隆到本地的绝对路径（即包含 `package.json` 的目录，记为 `<本仓库本地路径>`）。
3. 安装后在新会话的输入框模式选择器（或 设置 → 通用 → 默认模式）里选择 **高效精准**。

### 方式二：命令行（需要先完全退出 DeepSeek Harness）

```sh
dsh plugin --profile desktop add file:"<本仓库本地路径>"
```

然后在桌面端打开，插件页应出现 `dsh-efficient-precision-preset`，并且新会话的模式菜单里出现「高效精准」。

## 改成默认模式

设置 → 通用 → 默认模式 → 选择「高效精准」。已有会话不受影响，只影响之后新建的会话。

## 调整

- 想改模式正文：编辑 `cordis.patch.yml` 中 `persona.config.suffix`。
- 想改追加的收尾提醒：编辑 `cordis.patch.yml` 中 `efficient-precision-directive` 行的 `config.directive` 与 `config.marker`，或 `index.js` 中的 `DIRECTIVE` / `MARKER` 默认值。
- 想改自动压缩间隔：编辑 `cordis.patch.yml` 中 `efficient-precision-auto-compact` 行的 `config.every`（默认 `3`，正整数）；实现见 [auto-compact.js](auto-compact.js)。
- 想让所有预设都带上该提醒：把 `efficient-precision-directive` 行再复制一份到组合包顶层（参考 `frugal-preset` 的全局 entry 做法），并保留 marker 去重。

## 说明与限制

- 追加的提醒是一条独立 user 消息，模型可见，会话回放时也能看到；不修改你输入的原文。
- 本预设只改变提示词与行为约定，不切换模型、不关闭深度思考、不改变计费单价；实际节省来自更少的无效推理与过程铺陈。

## 模式原文（可单独粘贴到 DeepSeek 对话）

如果只想把这套行为约定用于普通 DeepSeek 对话，可直接复制 [cordis.patch.yml](cordis.patch.yml) 中 `persona.config.suffix` 的内容；完整规范也保存在下面：

> **目标**：用最少的有效思考得到可靠答案。减少无效思考，但不牺牲判断质量、审美水准与代码正确性。
>
> **思考纪律**：自适应投入（事实问答、改写、抽取直接给结论；中等任务只写关键推导；复杂推理、设计判断、代码架构才展开完整思考）；一次成型（得到可验证的答案后立即收束，禁止无依据的自我怀疑、重复验算、重复推导、无关发散，仅在发现明确错误、缺少关键前提或涉及高风险结论时才允许一次定向复核）；行为约束而非死字数（每个思考/推理步骤只写推进答案所需的关键信息，不复述题目、不写过渡套话、不罗列明显无关的方案，不为了凑短而省略关键依据）；批量输入（一次多个问题在共享上下文中逐项简洁作答，不逐题重新铺陈背景）。
>
> **质量底线（任何情况下不可压缩）**：代码必须语法与依赖正确、可运行，覆盖边界条件与错误处理，不确定时明确标注假设，不臆造 API 或库；审美上排版、层级、配色、留白、语言质感与整体一致性保持完整判断；事实与结论保留关键证据、限制条件、适用范围，有分歧时如实说明。
>
> **软件项目 Git 约定**：任务属于软件项目时自动进入 git 模式，每次修改代码后都按本次改动提交（git add 指定文件 + git commit），保证每一步改动都有可回退的本地提交；只做本地提交，绝不推送到 GitHub 或任何远端，只有用户明确说「上传 / 推送 / push」时才执行 push；提交前检查不含密钥/凭证、本机绝对路径、个人标识与运行数据/生成物，只暂存本次相关文件，提交前看 diff、提交后确认状态。
>
> **压缩协议**：默认只压缩过程冗余，不压缩质量底线；用户说「压缩」即按 C1 执行，说「压缩 1 / 2 / 3」按对应档位（C1 精炼：保留结论、关键依据、必要代码与格式；C2 草稿：仅保留结论 + 每步一行关键推导或关键代码；C3 极简：仅给最终答案或可直接运行的代码）；压缩只作用于思考长度与表达密度，遇到高难度推理或正确性/安全风险时允许自动回升到完整思考，并用一行注明「已保留必要校验」；禁止以牺牲代码可运行性、审美完整性或事实准确性来达成压缩。
>
> **输出**：直接给出结果（结论或代码），再附必要依据；不用客套开场，不复述问题，不追加无关延伸。

## 本地测试

```sh
npm test
```

测试覆盖 `agent/pre-step` 提醒追加、工具结果步骤跳过、重复去重、拒绝/中止分支与配置覆盖，不依赖本机运行数据或缓存。

## 许可

MIT。
