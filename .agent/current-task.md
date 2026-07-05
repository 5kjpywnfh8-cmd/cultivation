# Current Task

## Task

- id: phase4-task-004
- title: 星系探索支线任务（7个）
- status: in_progress
- priority: P2
- depends_on: []

## Retry

- retry_count: 0
- max_retries: 3

## Task Limits

- max_files_changed: 2
- max_files_added: 0
- max_diff_lines: 250
- hard_max_diff_lines: 350

## Risk

- risk_level: high
- risk_flags:
  - config_schema
  - event_contract

## Model Routing

- model_profile: standard
- thinking_profile: xhigh
- escalation_reasons:
  - risk_level:high
  - risk_flags:config_schema
  - risk_flags:event_contract
- routing_source: `.claude/model-routing.md`

## Goal

在 quest-config.json 和 QuestSystem.ts 中添加7个星系探索支线任务。

## Allowed Paths

- `src/config/quest-config.json`
- `src/systems/QuestSystem.ts`

## Forbidden Paths

- `.claude/agents/`
- `.claude/commands/`
- `.claude/skills/`
- `游戏制作/`
- `package-lock.json`

## Dirty Worktree

```text
```

已提交。
