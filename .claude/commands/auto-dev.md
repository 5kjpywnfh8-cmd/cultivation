---
description: 启动本项目 Ralph 风格 AI 全流程开发：规划、单任务开发、独立测试、失败回修、通过后提交。
allowed-tools: Task, Read, Write, Edit, Bash, Grep, Glob
---

使用 `coordinator` 作为主调度，按以下规则继续本项目自动开发。

## 输入范围

- 制作计划：`游戏制作/制作计划/`
- Agent 交流目录：`.agent/`
- 状态文件：`.agent/tasks.json`、`.agent/current-task.md`、`.agent/progress.md`
- 交接文件：`.agent/handoff.md`、`.agent/test-report.md`、`.agent/decisions.md`
- 报告目录：`.agent/reports/`
- 运行验证：`npm run build`，必要时使用 `run-cultivation`

## 执行要求

1. 如果 `.agent/tasks.json` 不存在或为空，先派发 `planner` 只读生成任务队列。
2. 每个任务必须包含 `allowed_paths`、`test_paths`、`forbidden_paths`、`commit_paths`、`task_limits`、`risk_level`、`risk_flags`；缺失时退回 Planner 补齐。
3. 每轮只选择一个 `pending` 或可重试的 `failed` 任务。
4. 记录任务开始前 `git status --short` 到 `.agent/current-task.md`。
5. 派发 `developer` 实现当前任务。Developer 只能修改 `allowed_paths` 和 `.agent/handoff.md`，不得提交。
6. 派发 `tester` 独立验证。Tester 默认只能写 `.agent/test-report.md`、`.agent/reports/`，只有任务列出 `test_paths` 时才可写测试文件；不得修业务代码，也不得提交。
7. Tester 必须检查 `git status --short`、`git diff --name-only`、`task_limits` 和 `risk_flags`，确认没有非任务改动、超限改动或 `forbidden_paths` 改动。
8. `FAIL` 时回到同一任务修复，最多重试 `max_retries` 次。
9. `PASS` 后更新任务状态和进度文件。
10. `PASS` 后优先使用 `/commit` 提交本轮改动，但只能 stage `commit_paths`，禁止 `git add .`。
11. 遇到需求矛盾、验证不可用、超出范围、越界改动、规模超限、高风险缺验证、同类失败重复 2 次或超过重试次数，标记 `blocked` 并停止。
12. `/auto-dev` 使用 `.agent/` 作为 agent 间通信层；不要把临时交接写入 `游戏制作/`。
13. `游戏制作/` 是长期设计和计划来源；`.agent/` 是当前执行现场。
14. 前端功能不只验证 build，必要时必须用 `run-cultivation`、浏览器或截图验证关键页面。

## 输出

返回本轮执行摘要：

- 当前任务
- Developer 报告路径
- Tester 报告路径
- 验证命令和结果
- 提交结果
- 下一任务或阻塞原因
