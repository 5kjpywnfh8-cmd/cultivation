# Decisions

Coordinator 在这里记录影响后续执行的关键决策。只记录会改变任务范围、优先级、依赖、验收标准或提交流程的决定。

## Active Decisions

- `/auto-dev` 下一轮开始前，先确保当前工作流护栏改动已提交或明确排除，避免污染业务任务 diff。
- `.agent/tasks.json` 当前为空；下一轮由 Planner 只读生成任务队列，Coordinator 写入。

## Decision Log

| Date | Task | Decision | Reason |
|------|------|----------|--------|
| 2026-07-05 | workflow-handoff-2026-07-05 | 将 `.agent/` 作为执行现场，`游戏制作/` 作为长期文档源 | 保持自动开发交接和长期设计文档分离 |
| 2026-07-05 | workflow-handoff-2026-07-05 | 后续业务任务必须带 `allowed_paths`、`commit_paths`、`task_limits`、`risk_flags` | 防止 subagent 越界、超大 diff 和高风险缺验证 |
