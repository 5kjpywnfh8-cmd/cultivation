# Current Task

## Task

- id: audit-task-001
- title: 修复词条槽分配机制（品质决定槽数）
- status: in_progress
- priority: P0
- depends_on: []

## Retry

- retry_count: 0
- max_retries: 3

## Task Limits

- max_files_changed: 3
- max_files_added: 0
- max_diff_lines: 200
- hard_max_diff_lines: 300

## Risk

- risk_level: high
- risk_flags:
  - config_schema

## Goal

重构 AffixSystem 词条槽分配逻辑，从"每+5强化等级解锁1槽"改为"品质决定词条槽数"（白1/绿2/蓝3/紫4/橙红金5）。

## Allowed Paths

- `src/systems/AffixSystem.ts`
- `src/systems/EnhanceSystem.ts`
- `src/systems/EquipmentSystem.ts`

## Forbidden Paths

- `.claude/agents/`
- `.claude/commands/`
- `.claude/skills/`
- `游戏制作/`
- `package-lock.json`
- `src/ui/`

## Commit Paths

- `.agent/`
- `src/systems/AffixSystem.ts`
- `src/systems/EnhanceSystem.ts`
- `src/systems/EquipmentSystem.ts`

## Dirty Worktree

```text
 M .agent/tasks.json
?? .agent/reports/compliance-audit-phase1-5-2026-07-06.md
?? AI_AGENT_WORKFLOW_GUIDE.md
```

## Acceptance

1. 词条槽数由装备品质决定（白1/绿2/蓝3/紫4/橙红金5）
2. EnhanceSystem 不再管理词条槽数（移除槽数增长代码）
3. 现有装备升级时按品质自动分配槽数
4. npm run build 通过
