---
title: Matt Pocock Skills 技能参考
slug: mattpocock-skills
summary: 按用户调用与模型调用梳理工程、效率两类 Skills，保留技能职责、调用关系与原始参考入口。
date: 2026-10-31
updated: 2026-11-01
tags:
  - 工程方法
  - Agent
  - 代码质量
  - 学习经验
kind: knowledge
publish: true
---

[author's web](https://www.aihero.dev/skills) highly recommond you to read it.
这些技能按"谁能调用"**这一维度划分：

- **用户调用（User-invoked）**：只有你手动输入时才能触发（例如 `/grill-me`），它们的职责是**编排**。
- **模型调用（Model-invoked）**：你可以调用，agent 也可以在任务合适时自动调用，它们承载**可复用的方法论**。

用户调用的技能可以调用模型调用的技能，但**绝不能调用另一个用户调用的技能**。

---

## 工程类（Engineering）

我日常写代码时使用的技能。

### 用户调用（User-invoked）

- `ask-matt`：询问哪个技能或流程适合你当前的情况。是本仓库中所有用户调用技能的路由器。
- `grill-with-docs`：拷问式会话，同时构建项目的领域模型，澄清术语，并就地更新 `GLOSSARY.md` 和 ADR（架构决策记录）。
- `triage`：让 issue 在由各种分诊角色组成的状态机中流转。
- `improve-codebase-architecture`：扫描代码库，寻找可以"深化"的机会，以可视化 HTML 报告呈现，然后对你选中的那一项进行拷问。
- `setup-matt-pocock-skills`：为本仓库配置工程类技能（issue 跟踪器、分诊标签、领域文档布局）。每个仓库在使用其他工程类技能之前运行一次。
- `to-spec`：把当前对话转化为规格说明（spec），并发布到 issue 跟踪器。不做访谈，只综合你们已经讨论过的内容。
- `to-tickets`：把任何计划、规格说明或对话拆分成一组"曳光弹式"（tracer-bullet）工单，每个工单都声明其阻塞关系；以文本形式写入本地文件，或在真实的跟踪器上使用原生的阻塞链接。
- `implement`：实现规格说明或工单集所描述的工作；在事先约定的接缝（seam）处驱动 `/tdd`，并在提交前以 `/code-review` 收尾。
- `implement-spec`：在一条集成分支上实现整个规格说明。把工单当作任务图来处理，在就绪的前沿节点上并行运行多个实现者子 agent 以获得最大并发度，最后以 `/code-review` 收尾。
- `wayfinder`：规划体量巨大、一次 agent 会话容纳不下的工作：在 issue 跟踪器上建立一张由"决策工单"组成的共享地图，并逐个解决，直到通往目的地的路径清晰为止。
- `retro`：在一次会话结束后，建议如何改进编码 agent 的环境（导航、自动化检查、编码规范、引导文件、工具），按严重程度从高到低排列。

### 模型调用（Model-invoked）

- `prototype`：构建一次性原型来回答某个设计问题——要么是一个可分享的单文件 HTML（用于状态/逻辑问题），要么是同一路由下可切换的若干截然不同的 UI 方案。
- `diagnosing-bugs`：针对疑难 bug 和性能回退的严谨诊断循环：建立一个能在该 bug 上变红的反馈回路 → 最小化 → 提出假设 → 插桩 → 修复 → 回归测试。
- `research`：针对一个问题，依据高可信度的一手来源进行调查，并把带引用的发现保存为仓库中的 Markdown 文件，作为后台 agent 运行。
- `tdd`：测试驱动开发，采用红-绿-重构循环，一次一个垂直切片地构建功能或修复 bug。
- `domain-modeling`：主动构建并完善项目的领域模型：对照术语表质疑术语，用边界场景做压力测试，并就地更新 `GLOSSARY.md` 和 ADR。
- `codebase-design`：设计"深模块"的通用准则与词汇：小接口背后承载大量行为，放置在干净的接缝上，并可通过该接口进行测试。
- `code-review`：对自某个固定点以来的 diff 进行双维度评审：**规范**（是否遵循仓库的编码规范，外加 Fowler 代码坏味道基线？）和**规格**（是否忠实实现了原始 issue/规格说明？），以并行子 agent 运行，使两者互不干扰。
- `pr`：Pull Request 正文应有的结构：摘要（用最小的可视化把改动讲清楚）、改动有效的前后对比证据，以及合并风险判断（单向门还是双向门，外加影响范围）。
- `wizard`：生成一个交互式 bash 向导，引导人类完成只有人才能完成的步骤：搭建基础设施、设置凭据或 CI 密钥、走查不熟悉的第三方控制台，或执行一次性的迁移/切换。

---

## 效率类（Productivity）

通用的工作流工具，不局限于代码。

### 用户调用（User-invoked）

- `grill-me`：被不依不饶地访谈，针对某个计划或设计，直到设计树的每个分支都得到解决。
- `handoff`：把当前对话压缩成一份交接文档，让另一个 agent 能够继续这项工作。
- `teach`：跨多次会话教你一项新技能或新概念，把当前目录当作有状态的教学工作区。
- `to-questionnaire`：把一个你自己无法回答的决策，转化为一份 Markdown 问卷，发给唯一能回答的那个人，可异步填写，也可在会议上一起填。它拷问的是你"这次发送"本身（发给谁、你需要得到什么），而不是问题主题。
- `wait-what`：在一条消息没有被理解的那一刻触发。agent 会补上你缺失的背景，用通俗的英语（plain English）并使用你的 `GLOSSARY.md` 词汇重新讲一遍。

### 模型调用（Model-invoked）

- `grilling`：不依不饶地访谈用户，针对某个计划、决策或想法，直到设计树的每个分支都得到解决。它是 `grill-me`、`grill-with-docs`、`triage`、`wayfinder` 和 `improve-codebase-architecture` 背后可复用的访谈原语。
- `writing-for-agents`：为 agent 撰写文档：技能（skills）、`AGENTS.md` / `CLAUDE.md`，以及 agent 通过指针才能到达的任何文档。
