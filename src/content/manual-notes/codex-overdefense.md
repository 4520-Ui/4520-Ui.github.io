---
title: AI 防御性代码与 Overdefense：识别、治理及提示词
slug: codex-overdefense
summary: 保留 Codex 默认约束、审查提示词、RTL 专用补充、静默兜底示例和提交检查，区分合理防御与过度防御。
date: 2026-10-31
updated: 2026-11-01
tags:
  - Codex
  - 代码审查
  - 过度工程化
  - RTL
kind: knowledge
publish: true
---

> **一句话结论：防御性编程（Defensive Programming）是防止合理可预见的错误；Overdefense（过度防御）是为缺乏依据的假设叠加校验、兜底、重试和抽象，反而掩盖 Bug、增加维护成本。目标不是“零防御”，而是“边界处验证，内部遵守契约，异常明确暴露”。**

## Quick Reference｜直接给 Codex / Claude Code 的提示词

### 1. 默认约束：每次写代码前附加
```text
请以最小、正确、可维护的改动完成当前任务：
1. 先阅读相关文件、调用链和既有约定；不猜测未检查的代码行为。
2. 只实现明确要求及其必要依赖；不顺手重构、不添加未请求的配置、兼容层、包装函数和未来扩展点。
3. 在真实信任边界验证不可信输入；内部已由类型、接口契约或上游校验保证的不变量不重复验证，必要时使用断言或清晰的错误暴露违反契约。
4. 不为理论上不可能的情况增加 try/except、默认值、fallback、重试或静默忽略；不以“让程序继续运行”为由掩盖错误。
5. 保留必要的安全检查、资源释放、超时、并发保护和项目明确规定的容错机制。
6. 优先遵循现有工程风格，保持最小 diff；运行相关测试，报告修改内容、验证结果和未验证风险，不宣称未执行的测试已通过。
```

### 2. 已经出现冗余代码：审查与精简
```text
请审查当前改动中的 Overdefense / Overengineering：
- 标出缺乏实际触发条件的重复检查、宽泛异常捕获、静默 fallback、无依据重试、一次性 helper、额外抽象和超出任务范围的修改。
- 对每一处说明：它在防范什么？该情况能否真实发生？是否已有上游保证？删除后是否破坏安全边界或接口契约？
- 仅移除证明确属冗余的部分；保留可达错误路径的处理、安全验证和必要测试。
- 提交最小改动，并报告「删除原因 / 保留的防护 / 测试结果 / 剩余风险」。
```

### 3. FPGA / RTL / HLS 专用补充
```text
针对 RTL、HLS 或 FPGA 数据通路，以接口规范、时序约束和可达状态为依据设计防护。
- 保持 ready/valid、复位、FIFO 满空、跨时钟域、数值溢出等真实边界处理；不得为省代码删除协议必需逻辑。
- 不擅自加入超时状态机、自动清零、默认丢包、额外 FIFO 或无依据的异常恢复路径。
- 对内部不变量优先在仿真/形式验证中使用 assertion；明确区分仅用于验证的断言与综合后实际存在的硬件保护。
- 任何增加寄存器、状态、MUX、Buffer、流水线级数的修改都应说明必要性及其时序/资源影响。
```

### 4. 提交前 30 秒检查
- [ ] 每个校验对应真实输入风险、接口约束或明确需求？
- [ ] 是否存在 `except Exception: pass`、无日志返回默认值、无限重试等掩盖故障的逻辑？
- [ ] 是否重复检查了已经被类型/上游接口保证的条件？
- [ ] 是否引入未请求的抽象、兼容代码、配置项、文件或重构？
- [ ] 是否保留外部输入安全校验、认证授权、资源清理和必要的协议检查？
- [ ] 修改是否最小且通过相关测试？

## 核心概念：防御性编程与过度防御的界线
| 场景 | 合理防御 | Overdefense 典型表现 |
|---|---|---|
| 用户输入/API/文件 | 校验类型、范围、格式与权限 | 同一输入经多个可信内部函数反复校验 |
| 内部函数 | 遵守清晰契约；不变量失效时明确报错 | 所有参数都判空、出错默默返回 0/空列表 |
| 外部网络服务 | 必要超时、有限重试、清晰错误 | 所有异常无条件重试、多层 fallback 伪装成功 |
| 抽象与扩展 | 为已存在的复用和变化建立接口 | 为单次调用创建 factory、adapter、plugin system |
| FPGA 数据通路 | ready/valid、复位、满空、位宽/CDC 等必要约束 | 假想异常触发大量额外状态机和兜底路径 |

**关键判断：**“内部”不等于“可信”。来自内部 API、消息队列、持久化存储的数据，只要跨越了新的信任边界，就可能需要重新验证；不能机械使用“只在用户入口校验”代替威胁分析。

## 典型例子：为什么静默兜底反而危险
```python
# 不合理：输入约定已经保证 items 是有效列表时，以下防护会掩盖 Bug
def total(items):
    try:
        if items is None:
            return 0
        return sum(max(0, int(x.price or 0)) for x in items)
    except Exception:
        return 0  # 把数据结构错误、类型错误伪装成正常结果

# 更清晰：可信内部接口且输入契约已被验证
def total(items):
    return sum(x.price for x in items)
```
如果 `items` 来自外部 JSON，就**必须先在边界验证**其结构、类型和合法范围，再传入内部计算。不可把上述精简写法直接用于不可信输入。

## 为什么 AI 容易过度防御
AI Coding Agent 可能把“稳健、通用、考虑边界情况”理解为“尽可能覆盖一切假想情况”，从而产生：
- **防护堆叠**：重复 `if not x`、宽泛 `try/except`、层层 fallback。
- **假成功（Silent Failure）**：遇到异常直接返回默认值，Bug 从显式失败变成隐蔽数据错误。
- **过度抽象（Speculative Generality）**：为一次使用创建通用框架、接口、工厂或配置系统。
- **范围蔓延（Scope Creep）**：修一个 Bug，却重构大量无关文件并增加测试/文档样板。

根因通常不是“防御本身有错”，而是**缺乏明确的输入契约、失效策略和改动范围**。

## 判断方法：三问决定留还是删
1. **可达性**：这个异常在当前类型、状态机、调用链及外部依赖下能真实出现吗？
2. **边界与后果**：它属于外部不可信输入、真实运行环境故障还是内部逻辑错误？发生后应拒绝、恢复还是快速失败（Fail Fast）？
3. **复杂度收益**：增加的检查/状态/抽象是否实质降低风险，且值得额外维护、测试与硬件资源成本？

可归纳为：**真实边界 → 明确验证；可恢复故障 → 有界恢复；违反内部契约 → 清晰失败；不存在的场景 → 不增加代码。**

## 工程原则与误区
- **YAGNI**：You Aren't Gonna Need It。不要为了尚未出现的需求构建框架；不是拒绝当前任务必需的扩展性。
- **KISS**：Keep It Simple。最简单的是“满足全部真实约束的最小实现”，不是省略安全要求。
- **Fail Fast**：尽早暴露无法安全继续的错误；不是所有错误都必须导致整个进程崩溃。
- **设计契约（Design by Contract）**：明确前置条件、后置条件、不变量和责任边界，减少重复校验。
- **安全与可靠性例外**：认证授权、SQL 注入防护、跨信任边界校验、资金/硬件安全、资源释放、关键协议状态检查不得为了“代码简洁”任意删除。

## 关联与来源
- 防御性编程 解决真实异常；过度工程化 与 Overdefense 均可能增加无效复杂度。
- YAGNI、Fail Fast、契约式设计 帮助建立清晰的设计边界。
- 代码审查 应检查复杂度、功能正确性和安全边界，而不只是代码行数。

**参考资料：**
- Anthropic, *Prompting best practices*（含 Avoid over-engineering 提示词）：https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices
- Google, *What to look for in a code review*（复杂度与过度工程化）：https://google.github.io/eng-practices/review/reviewer/looking-for.html
- OWASP, *Input Validation Cheat Sheet*（信任边界与输入验证）：https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html
- Google, *Small CLs*（最小改动、减少无关重构）：https://google.github.io/eng-practices/review/developer/small-cls.html
