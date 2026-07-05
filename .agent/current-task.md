# Current Task

## Task

- id: phase4-task-003
- title: 灵田系统10级升级与种子阶梯
- status: in_progress
- priority: P2
- depends_on: []

## Retry

- retry_count: 0
- max_retries: 3

## Task Limits

- max_files_changed: 1
- max_files_added: 0
- max_diff_lines: 200
- hard_max_diff_lines: 300

## Risk

- risk_level: normal
- risk_flags:
  - config_schema

## Goal

将 FarmSystem.ts 灵田等级上限从5级扩展到10级，新增 Lv6/Lv8/Lv10 种子配置。

## Scope

### Allowed Paths

- `src/systems/FarmSystem.ts`

### Forbidden Paths

- `.claude/agents/`
- `.claude/commands/`
- `.claude/skills/`
- `游戏制作/`
- `package-lock.json`
- `src/core/`
- `src/config/`

### Commit Paths

- `.agent/`
- `src/systems/FarmSystem.ts`

## Dirty Worktree Before Start

```text
 M .agent/progress.md
 M .claude/agents/coordinator.md
 M .claude/commands/auto-dev.md
 M .claude/skills/agent-workflow/SKILL.md
```

`.agent/progress.md` 是本轮改动，`.claude/` 文件为 workflow 配置（由外部修改，不纳入本轮提交）。

## Acceptance

1. 灵田可升级到10级（当前上限5级）
2. Lv6解锁稀有种子，Lv8解锁史诗种子，Lv10解锁传说种子
3. Lv6-10升级消耗包含新材料（星辰等）
4. 自动收获和补种逻辑支持新的生长时间
5. 现有的Lv2/Lv4种子行为和ID保持不变
6. npm run build 通过
