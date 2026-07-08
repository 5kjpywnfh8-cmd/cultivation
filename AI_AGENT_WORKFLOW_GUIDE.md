# AI Agent Workflow Guide

这是一套面向个人项目和小团队的 AI 自动开发流程。目标是让 AI 能处理较长开发任务，同时保持范围清晰、可断点续接、可验证、可提交。

核心思想：

- `.claude/` 放命令、角色、流程和模型路由。
- `.agent/` 放当前执行现场和 agent 交接记录。
- 长期产品/设计/计划文档单独保存，不混入执行现场。
- 每轮只做一个小任务，但 `/auto-dev` 可以连续循环多轮。
- Tester 独立验证，PASS 后才由 Coordinator 提交。

## Agent 硬规则

本项目以 `游戏制作/设计方案/` 为需求源。所有开发、修复、审查和测试都必须遵循：

`设计方案 > 制作计划 > 当前实现`

Agent 在执行任务前必须读取 `游戏制作/设计方案/总览.md` 和任务对应的系统设计文档。未读取设计文档不能判定 PASS。

如果实现与设计方案不一致，默认判为问题；只有 `游戏制作/设计方案/`、`游戏制作/审查报告/` 或明确设计决策记录已说明接受当前实现时，才允许标为符合。遇到 `待决策项` 或设计冲突时，必须标记为 `设计冲突需决策`，不能由 agent 自行拍板。

## 目录职责

推荐结构：

```text
project/
  .claude/
    agents/
      coordinator.md
      planner.md
      developer.md
      tester.md
      documenter.md
    commands/
      auto-dev.md
      update-docs.md
    skills/
      agent-workflow/
    model-routing.md

  .agent/
    tasks.json
    current-task.md
    handoff.md
    test-report.md
    decisions.md
    progress.md
    reports/
    archive/

  游戏制作/            # 可替换成 docs/、product/、design/ 等长期文档目录
```

职责划分：

- `AGENTS.md`：Codex 项目级自动规则入口，也是跨 agent 的统一规则源。
- `CLAUDE.md`：Claude Code 项目级自动规则入口，必须指向并服从 `AGENTS.md`。
- `.claude/`：Claude Code 配置层。定义命令、agent 分工、工作流规则、模型路由。
- `.agent/`：执行现场。保存当前任务、任务队列、交接、测试报告、进度和决策。
- `游戏制作/`：长期文档源。保存制作计划、设计方案、制作指令、测试计划和审查报告。

`.agent/` 不替代长期文档，长期文档也不承接临时执行交接。

根目录规则文件不归档到 `.agent/`，避免执行现场变成第二套规则源。

## 需求源优先级

审查和测试必须以设计方案为需求源，而不是以当前实现自洽为准。

1. 设计方案优先：`游戏制作/设计方案/` 是玩法规则、系统边界、公式和数值的主需求源。
2. 制作计划其次：`游戏制作/制作计划/` 只用于确认阶段范围、任务拆分和验收项。
3. 当前实现最后：当前代码只能作为证据，不能反向定义需求。

如果实现与设计方案不一致，默认判为问题；只有 `游戏制作/审查报告/` 或明确设计决策记录说明接受当前实现，才能标为符合。

## Superpowers 方法层

Superpowers 可作为全局安装的通用方法库使用，但只处在方法层，不能接管本项目的需求权威、任务边界、审查报告或门禁脚本。

可吸收的流程：

- 计划：借用 `brainstorming` / `writing-plans`，先明确目标、范围、验收、风险和执行顺序，再写入 `.agent/tasks.json` 或当前任务计划。
- TDD：借用 red/green/refactor 纪律，先补失败的 `tests/design/*.test.mjs`，再做最小实现，再跑相关测试和 `npm run verify:design`。
- 调试：借用 `systematic-debugging`，按“复现证据 -> 最小化问题 -> 假设验证 -> 修复 -> 回归验证”记录过程。
- 完成：借用 `verification-before-completion`，提交 PASS 前必须列出实际验证命令、结果和剩余风险。

不可吸收为硬规则的流程：

- 不强制使用 Superpowers 的 git worktree 流程。
- 不用 Superpowers 的 mandatory workflow 覆盖本项目 `planner -> coordinator -> developer -> tester -> coordinator`。
- 不用 Superpowers 判断设计 PASS；PASS 仍以 `游戏制作/设计方案/`、审查表、`tests/design/` 和 `npm run verify:design` 为准。
- 如果 Superpowers 与 `游戏制作/设计方案/`、`游戏制作/审查报告/`、`.agent/tasks.json` 或 hooks 冲突，以本项目规则为准；无法判断时标记为 `设计冲突需决策`。

## Agent 分工

- `coordinator`：主调度。选择任务、派发子 agent、处理失败回环、提交 PASS 任务。
- `planner`：只读规划。读取长期计划和代码现状，生成可执行任务队列。
- `developer`：单任务开发。只改当前任务允许路径，完成后写 handoff。
- `tester`：独立验证。不相信 Developer 结论，不修业务代码，输出 PASS / FAIL / BLOCKED。
- `documenter`：长期文档维护。只更新长期文档，不参与 `.agent/` 执行现场。

推荐固定流程：

```text
planner -> coordinator -> developer -> tester -> coordinator
```

## `/auto-dev` 连续循环

`/auto-dev` 是连续循环命令，不是单任务命令。

每轮仍只处理一个任务：

1. Coordinator 检查 `.agent/tasks.json`。
2. 如果任务队列为空，派发 Planner 生成任务。
3. Coordinator 选择一个 `pending` 或可重试 `failed` 任务。
4. 写入 `.agent/current-task.md`。
5. Developer 实现当前任务。
6. Developer 更新 `.agent/handoff.md`。
7. Tester 独立验证，并读取当前任务对应的设计方案。
8. Tester 更新 `.agent/test-report.md`，必须包含设计方案对比审查。
9. PASS 后 Coordinator 检查 diff 范围和任务限制。
10. PASS 后只 stage `commit_paths` 并提交。
11. 归档 handoff/test-report 到 `.agent/reports/`。
12. 立即进入下一任务。

停止条件：

- 没有 `pending` 或可重试 `failed` 任务。
- 当前任务 `BLOCKED`。
- 超过 `max_retries`，或同类失败重复 2 次。
- 出现越界改动或无法归因的 dirty worktree。
- 触碰 `forbidden_paths`。
- 超出 `task_limits`。
- 高风险任务缺少验证证据。
- Tester 未读取对应设计文档，或 `.agent/test-report.md` 缺少设计方案 vs 当前实现对比表。
- 构建、测试或浏览器验证环境不可用，且当前任务无法修复。
- 用户明确要求停止。

## `/update-docs` 文档流程

`/update-docs` 独立于 `/auto-dev`。

用途：

- 扩展玩法设计。
- 同步制作计划状态。
- 补充系统说明。
- 整理任务优先级。
- 在明确要求时补充制作技术指导。

规则：

- 默认只更新长期文档目录，例如 `游戏制作/` 或 `docs/`。
- 不改 `src/`。
- 不更新 `.agent/`。
- 不进入 Developer/Tester 代码实现流程。
- 如果代码和文档冲突，标记为“待确认”或“部分完成”，不要直接标成完成。

## 任务 Schema

每个任务必须有清晰边界：

```json
{
  "id": "task-001",
  "title": "简短任务名",
  "status": "pending",
  "priority": "P1",
  "depends_on": [],
  "allowed_paths": ["src/feature"],
  "test_paths": [".agent/test-report.md", ".agent/reports/"],
  "forbidden_paths": [".claude/agents/", ".claude/commands/", ".claude/skills/", "docs/", "package-lock.json"],
  "commit_paths": [".agent/", "src/feature"],
  "task_limits": {
    "max_files_changed": 5,
    "max_files_added": 3,
    "max_diff_lines": 300,
    "hard_max_diff_lines": 500,
    "max_added_lines_per_existing_large_file": 80
  },
  "risk_level": "normal",
  "risk_flags": [],
  "model_profile": "standard",
  "thinking_profile": "xhigh",
  "escalation_reasons": [],
  "acceptance": ["验收标准 1", "验收标准 2"],
  "verify_commands": ["npm run build"],
  "retry_count": 0,
  "max_retries": 3
}
```

关键字段：

- `allowed_paths`：Developer 允许修改的业务路径，必须非空。
- `test_paths`：Tester 允许写测试或报告的路径。
- `forbidden_paths`：当前任务禁止修改的路径。
- `commit_paths`：Coordinator 最终允许 stage/commit 的路径。
- `task_limits`：单任务规模限制。
- `risk_flags`：高风险标记，例如存档、公共状态、配置 schema、事件契约、资源 ID、UI 数据绑定。
- `model_profile` / `thinking_profile`：模型和 thinking 档位。
- `escalation_reasons`：升级或高风险原因。

## 模型路由

使用供应商无关档位，不在仓库里硬编码具体模型名。具体模型由 `ccswitch` 或本机配置映射。

推荐策略：

- 默认：`standard/xhigh`
- 救场：`rescue/xhigh`

规则：

- 普通任务和高风险任务都先用 `standard/xhigh`。
- `risk_level: high` 或 `risk_flags` 非空，只记录到 `escalation_reasons`，不自动切换模型。
- `BLOCKED`、`retry_count >= 2`、越界判断、提交范围冲突、跨系统决策时，升 `rescue/xhigh`。
- 不使用无 thinking 的低阶模型。
- 成本优化主要靠拆小任务、裁剪上下文、限制路径和减少模型切换。

## 安全护栏

必须遵守：

- Developer 只能修改 `allowed_paths` 和 `.agent/handoff.md`。
- Tester 默认只能写 `.agent/test-report.md` 和 `.agent/reports/`。
- Tester 必须在 `.agent/test-report.md` 写明已读取的设计文档。
- Tester 必须输出 `设计方案 vs 当前实现` 对比表；未读取设计文档不能判定 PASS。
- Developer 和 Tester 禁止 `git commit`。
- Coordinator 只能在 Tester PASS 后提交。
- 提交前必须检查 `git status --short` 和 `git diff --name-only`。
- 禁止 `git add .` 和 `git add -A`。
- 只能 stage 当前任务的 `commit_paths`。
- 运行前已有 dirty 文件必须记录，不能纳入本轮提交。
- 发现越界、超限、缺验证或无法判断来源时，标记 `BLOCKED`。

推荐默认规模：

- 修改文件 ≤ 5 个。
- 新增文件 ≤ 3 个。
- diff 建议 ≤ 300 行，硬上限 500 行。
- Vue 组件硬上限 450 行。
- TS 系统文件硬上限 600 行。
- 既有超大文件单次新增不得超过 80 行。

## Tester 报告硬性格式

`.agent/test-report.md` 至少包含：

```markdown
### 设计方案对比审查

已读取设计文档：
- `游戏制作/设计方案/...`

| 审查项 | 设计依据 | 设计要求 | 当前实现证据 | 结论 | 修复指导 |
|------|------|------|------|------|------|
| ... | `...md` | ... | `src/...` | 符合/部分符合/不符合/设计冲突需决策 | ... |
```

结论只允许：`符合`、`部分符合`、`不符合`、`设计冲突需决策`。

未读取设计文档不能判定 PASS。只通过构建、类型检查或配置解析，不等于符合设计方案。

正式整体审查、合规审计和长期修复清单必须放入 `游戏制作/审查报告/`；`.agent/reports/` 只保存执行过程中的 handoff、test-report、失败复盘和临时证据。

## 迁移到其他项目

1. 拷贝 `.claude/agents/`。
2. 拷贝 `.claude/commands/`。
3. 拷贝 `.claude/skills/agent-workflow/`。
4. 拷贝 `.claude/model-routing.md`。
5. 初始化 `.agent/`：

```text
.agent/
  tasks.json
  current-task.md
  handoff.md
  test-report.md
  decisions.md
  progress.md
  reports/
  archive/
```

6. 把 Planner 的输入文档路径改成目标项目的长期文档目录，例如：

```text
docs/plan/
docs/design/
docs/requirements/
```

7. 把 `/update-docs` 的允许写入范围改成目标项目文档目录。
8. 根据项目技术栈调整默认验证命令，例如：

```text
npm run build
npm run test
pnpm typecheck
cargo test
pytest
```

9. 在 `ccswitch` 或本机配置里映射：

```text
standard -> 日常主力模型，开启最高 thinking
rescue   -> 最强救场模型，开启最高 thinking
```

10. 第一次运行 `/auto-dev` 前，先确保工作区干净。

## 推荐使用方式

日常自动开发：

```text
/auto-dev
```

只规划不开发：

```text
使用 planner 根据长期计划生成 .agent/tasks.json，先不要进入 developer。
```

同步长期文档：

```text
/update-docs 根据当前代码同步计划完成状态
```

遇到自动流程异常：

```text
停止 /auto-dev
检查 git status
查看 .agent/current-task.md
查看 .agent/handoff.md
查看 .agent/test-report.md
必要时将任务标记 BLOCKED
```

## 核心取舍

这套流程优先保证：

- 任务边界清楚。
- 失败可追踪。
- 验证可复现。
- 提交可回滚。
- 长任务可断点续接。

它不追求完全无人监管。遇到越界、连续失败、需求冲突和无法验证时，应停止并让人判断。
