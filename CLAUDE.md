# Claude Code Project Rules

本文件是 Claude Code 在 `D:\VScode\cultivation` 的项目级自动入口。

## 必须遵守

- 先读取并遵守根目录 `AGENTS.md`；它是本项目跨 agent 的统一规则源。
- 不把项目硬规则复制到 `.agent/`；`.agent/` 只保存执行现场、交接、临时报告和验证证据。
- 需求优先级始终是：`游戏制作/设计方案/` > 制作计划 > 当前实现 > 项目本地 skill > Superpowers 方法。
- 开发、修复、review、测试和 PASS 判断前，按 `AGENTS.md` 中的设计合规门禁执行。
- Superpowers 只能作为计划、TDD、调试、review 和完成前验证的方法层辅助，不能替代设计方案、审查报告或门禁脚本。

## Claude Code 入口说明

Claude Code 自动读取本文件后，应把 `AGENTS.md` 视为项目规则正文。若本文件与 `AGENTS.md` 不一致，以 `AGENTS.md` 为准；若 `AGENTS.md` 与 `游戏制作/设计方案/` 不一致，以设计方案为准。
