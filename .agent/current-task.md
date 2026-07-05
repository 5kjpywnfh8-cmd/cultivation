# Current Task

当前没有进行中的任务。由 Coordinator 在每轮 `/auto-dev` 开始时写入本文件。

## Task

- id:
- title:
- status:
- priority:
- depends_on:

## Retry

- retry_count:
- max_retries:

## Goal

-

## Scope

### Allowed Paths

-

### Test Paths

- `.agent/test-report.md`
- `.agent/reports/`

### Forbidden Paths

- `.claude/agents/`
- `.claude/commands/`
- `.claude/skills/`
- `游戏制作/`
- `package-lock.json`

### Commit Paths

- `.agent/`
- 由 Coordinator 根据 `allowed_paths + test_paths + .agent/` 填写

### Out of Scope

-

## Dirty Worktree Before Start

Coordinator 在任务开始前记录 `git status --short`。已有无关改动不得纳入本轮提交。

```text
未记录
```

## Acceptance

-

## References

### Design Refs

-

### Instruction Refs

-

## Verify Commands

```bash
npm run build
```

## Boundary Check

- Developer 只能修改 `allowed_paths` 和 `.agent/handoff.md`。
- Tester 默认只能写 `.agent/test-report.md`、`.agent/reports/`；只有本任务列出 `test_paths` 时才可写测试文件。
- Coordinator 提交前必须检查 `git status --short` 和 `git diff --name-only`，只提交 `commit_paths`。

## Notes

-
