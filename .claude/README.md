# Cultivation Claude Setup

本目录是项目内 AI 全流程开发配置。

## 分工

- `commands/auto-dev.md`：一键启动自动开发流程。
- `commands/update-docs.md`：独立更新 `游戏制作/` 文档，不进入开发流程。
- `model-routing.md`：供应商无关的模型档位和 thinking 路由规则。
- `agents/coordinator.md`：主调度，负责状态推进、失败回环和通过后提交。
- `agents/planner.md`：只读规划，生成 `.agent/tasks.json`。
- `agents/developer.md`：单任务开发，只改当前任务允许范围，不提交。
- `agents/tester.md`：独立验证，不相信开发报告，不修业务代码。
- `agents/documenter.md`：文档维护，只更新 `游戏制作/`，不改业务代码。
- `skills/agent-workflow/`：流程说明。
- `skills/run-cultivation/`：启动 Vite、Playwright 截图和页面验证。
- `workflows/auto-dev-cycle.md`：流程备忘，不作为真实执行入口。

## 执行现场

根目录 `.agent/` 是 `/auto-dev` 的 agent 交流目录，用于断点续接和交接：

- `.agent/tasks.json`：任务队列。
- `.agent/current-task.md`：当前任务单。
- `.agent/handoff.md`：Developer 最新交接。
- `.agent/test-report.md`：Tester 最新验证结论。
- `.agent/decisions.md`：Coordinator 关键决策。
- `.agent/progress.md`：整体推进状态。
- `.agent/reports/`：历史执行报告。

`.agent/` 只保存执行现场，不替代 `游戏制作/`。长期设计、计划、测试计划和正式审查报告仍放在 `游戏制作/`。

任务必须带路径边界：

- `allowed_paths`：Developer 允许修改的业务路径，必须非空。
- `test_paths`：Tester 允许写入的测试路径；默认只写 `.agent/test-report.md` 和 `.agent/reports/`。
- `forbidden_paths`：本任务禁止修改的路径。
- `commit_paths`：Coordinator 最终允许 stage/commit 的路径。
- `task_limits`：单任务规模限制，包括修改文件数、新增文件数、diff 行数和文件长度限制。
- `risk_level` / `risk_flags`：高风险标记，用于存档、公共状态、配置 schema、事件契约、资源 id、UI 数据绑定等额外验证。
- `model_profile` / `thinking_profile`：模型和 thinking 档位，使用 `standard/xhigh`、`rescue/xhigh`，由 `ccswitch` 映射到真实模型。
- `escalation_reasons`：模型升级原因，只影响当前任务或当前决策。

默认规模限制：

- 修改文件 ≤ 5 个。
- 新增文件 ≤ 3 个。
- diff 建议 ≤ 300 行，硬上限 500 行。
- Vue 组件硬上限 450 行，TS 系统文件硬上限 600 行。
- 已有超大文件只允许小补丁，单次新增不得超过 80 行。

## 推荐启动方式

```text
/auto-dev
```

用于代码开发流程：规划、开发、测试、失败回修、通过后提交。

或直接要求：

```text
使用 coordinator，根据 游戏制作/制作计划/ 继续自动开发。每轮只做一个任务，Tester PASS 后再提交。
```

独立更新文档时使用：

```text
/update-docs
```

用于扩展和同步 `游戏制作/` 文档，不改 `src/`，不自动提交。

## 模型路由

模型路由使用供应商无关档位，不在 agent frontmatter 中硬编码具体模型名：

- 普通任务和高风险任务：`standard/xhigh`。
- `risk_level: high` 或存在 `risk_flags`：只记录到 `escalation_reasons`，不自动切换模型。
- `BLOCKED`、`retry_count >= 2`、越界判断、提交范围冲突或跨系统决策：`rescue/xhigh`。

不使用 `cheap` 或无 thinking 的低阶模型。具体模型由 `ccswitch` 外部配置映射。

## 插件

已安装并启用：

- `typescript-lsp`：TypeScript/JavaScript 代码智能。
- `security-guidance`：安全检查护栏。
- `commit-commands`：提供 `/commit` 等 Git 命令。

## 硬规则

- `.claude/agents/` 是唯一真实角色定义。
- `.agent/` 是 `/auto-dev` 的 agent 间通信层。
- `/auto-dev` 每轮开始前记录 dirty worktree，提交前检查 `git status --short` 和 `git diff --name-only`。
- `/auto-dev` 每轮必须遵守 `task_limits`，超限或高风险缺验证时标记 `blocked`。
- `/auto-dev` 每轮必须记录 `model_profile`、`thinking_profile` 和 `escalation_reasons`。
- 禁止 `git add .` 和 `git add -A`；只能 stage 当前任务 `commit_paths`。
- 发现越界改动、无关 dirty 文件无法排除、或触碰 `forbidden_paths` 时，标记 `blocked`，不提交。
- 涉及 `GameState`、存档、配置 schema、事件名、资源 id、UI 数据绑定时必须设置 `risk_flags`。
- 前端功能不能只用 build 验证，必要时使用 `run-cultivation`、浏览器或截图。
- Developer 和 Tester 禁止 `git commit`。
- Coordinator 在 Tester `PASS` 后优先使用 `/commit`。
- 失败状态不提交。
- 业务实现不写在 skill 里，skill 只放工具和流程说明。
- `/update-docs` 只更新 `游戏制作/`，不进入 `/auto-dev`。
- `游戏制作/制作指令/` 是工程师/Agent 按需选用的执行参考，不是主需求源。
- 详细技术指导只在用户明确要求时写入 `游戏制作/制作指令/` 或 `游戏制作/制作计划/09-技术架构.md`。
- 制作计划中的任务可以引用相关设计方案和制作指令，但不要把制作指令全文塞进任务描述。
