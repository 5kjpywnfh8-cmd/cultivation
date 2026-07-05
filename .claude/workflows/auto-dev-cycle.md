# Auto Dev Cycle

本 workflow 只作为流程说明。实际入口使用 `/auto-dev`，真实角色定义在 `.claude/agents/`。

## 流程

```text
coordinator
  -> planner: 只读分析，生成 .agent/tasks.json
  -> developer: 单任务实现，不提交
  -> tester: 独立验证，不修业务代码
  -> developer: 失败回修
  -> tester: 复测
  -> coordinator: PASS 后更新状态并 /commit
```

## 状态

- `pending`：未开始
- `in_progress`：开发中
- `testing`：验证中
- `failed`：失败但可重试
- `blocked`：需要人工判断
- `done`：通过并已提交

## 项目状态文件

```text
.agent/tasks.json
.agent/current-task.md
.agent/progress.md
.agent/reports/
```

## 约束

- 每轮只处理一个任务。
- Developer 和 Tester 禁止提交。
- 只有 Coordinator 能在 Tester 判定 `PASS` 后提交。
- 失败最多重试 `max_retries` 次。
- 前端任务至少运行 `npm run build`，必要时使用 `run-cultivation` 截图验证。
