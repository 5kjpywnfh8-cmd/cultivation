---
description: 启动本项目 Ralph 风格 AI 全流程开发：持续循环规划、开发、独立测试、失败回修、通过后自动提交并继续。
allowed-tools: Task, Read, Write, Edit, Bash, Grep, Glob
---

使用 `coordinator` 作为主调度，按以下规则持续自动开发。

`/auto-dev` 是连续循环命令，不是单任务命令。每轮仍然只处理一个任务，但 Tester `PASS` 后必须自动提交并立即进入下一个可执行任务，不得在单个任务完成后等待用户确认。

## 输入范围

- 制作计划：`游戏制作/制作计划/`
- Agent 交流目录：`.agent/`
- 状态文件：`.agent/tasks.json`、`.agent/current-task.md`、`.agent/progress.md`
- 交接文件：`.agent/handoff.md`、`.agent/test-report.md`、`.agent/decisions.md`
- 报告目录：`.agent/reports/`
- 模型路由：`.claude/model-routing.md`
- 运行验证：`npm run build`，必要时使用 `run-cultivation`

## Auto Loop Mode

执行策略：continue until stop conditions。

1. 检查工作区和 `.agent/tasks.json`。
2. 如果 `.agent/tasks.json` 不存在或为空，先派发 `planner` 只读生成任务队列。
3. 选择一个 `pending` 或可重试的 `failed` 任务。
4. 根据 `.claude/model-routing.md` 设置 `model_profile`、`thinking_profile`、`escalation_reasons`。
5. 记录任务开始前 `git status --short` 到 `.agent/current-task.md`。
6. 派发 `developer` 实现当前任务。Developer 只能修改 `allowed_paths` 和 `.agent/handoff.md`，不得提交。
7. 派发 `tester` 独立验证。Tester 默认只能写 `.agent/test-report.md`、`.agent/reports/`，只有任务列出 `test_paths` 时才可写测试文件；不得修业务代码，也不得提交。
8. Tester 必须检查 `git status --short`、`git diff --name-only`、`task_limits`、`risk_flags` 和模型路由字段，确认没有非任务改动、超限改动或 `forbidden_paths` 改动。
9. `FAIL` 时回到同一任务修复，最多重试 `max_retries` 次；同类失败重复 2 次即 `BLOCKED`。
10. `PASS` 后更新任务状态和进度文件。
11. `PASS` 后自动提交并继续：只 stage 当前任务 `commit_paths`，禁止 `git add .` 和 `git add -A`。
12. 提交后归档本轮 `.agent/handoff.md` 和 `.agent/test-report.md` 到 `.agent/reports/`。
13. 归档后立即选择下一个可执行任务，继续循环。

## Stop Conditions

只有以下情况可以停止：

- 没有 `pending` 或可重试的 `failed` 任务。
- 任务被标记为 `BLOCKED`。
- 超过 `max_retries`，或同类失败重复 2 次。
- 出现越界改动、无法归因的 dirty worktree、或触碰 `forbidden_paths`。
- 超出 `task_limits` 或高风险任务缺少验证证据。
- 构建、测试、浏览器验证或运行环境不可用，且无法在当前任务内修复。
- 用户明确要求暂停或停止。

## 执行要求

1. 每个任务必须包含 `allowed_paths`、`test_paths`、`forbidden_paths`、`commit_paths`、`task_limits`、`risk_level`、`risk_flags`；缺失时退回 Planner 补齐。
2. 每个任务必须包含 `model_profile`、`thinking_profile`、`escalation_reasons`；缺失时由 Coordinator 按 `.claude/model-routing.md` 补齐。
3. 每轮只选择一个任务执行，但 `/auto-dev` 会连续执行多轮。
4. `PASS 后自动提交并继续` 是默认行为，不要在单个任务完成后输出最终总结并等待用户。
5. `/auto-dev` 使用 `.agent/` 作为 agent 间通信层；不要把临时交接写入 `游戏制作/`。
6. `游戏制作/` 是长期设计和计划来源；`.agent/` 是当前执行现场。
7. 前端功能不只验证 build，必要时必须用 `run-cultivation`、浏览器或截图验证关键页面。

## Model Routing

- 普通任务和高风险任务：`standard/xhigh`。
- `risk_level: high` 或 `risk_flags` 非空：只记录到 `escalation_reasons`，不自动切换模型。
- `retry_count >= 2`、`BLOCKED`、越界判断、提交范围冲突或跨系统决策：`rescue/xhigh`。
- 不使用 `cheap` 或无 thinking 的低阶模型。
- 具体模型由 `ccswitch` 外部映射；仓库内只记录档位和升级原因。

## 输出

只有触发 stop conditions 时才返回最终摘要：

- 已完成任务和 commit 列表
- 停止原因
- 最后一个 Developer 报告路径
- 最后一个 Tester 报告路径
- 剩余 pending/failed/blocked 任务数量
- 最后使用的 `model_profile`、`thinking_profile`、`escalation_reasons`
- 下一步建议
