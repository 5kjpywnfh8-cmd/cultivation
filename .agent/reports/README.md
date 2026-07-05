# Reports

本目录保存 `/auto-dev` 执行过程中产生的临时开发报告、测试报告和失败复盘。

## 规则

- 当前最新交接仍写入 `.agent/handoff.md` 和 `.agent/test-report.md`。
- 需要保留历史证据时，将报告复制或追加到本目录。
- Coordinator 进入下一任务前，必须把上一轮 `handoff.md` 和 `test-report.md` 归档到本目录，除非当前任务从未进入开发或测试。
- 文件名建议使用任务 id 和报告类型，例如 `phase4-001-developer.md`、`phase4-001-tester.md`。
- 本目录只放执行报告；正式审查报告仍放入 `游戏制作/审查报告/`。
