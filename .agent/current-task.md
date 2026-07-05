# Current Task

## Task

- id: phase4-task-002
- title: 双天气叠加系统（混沌星）
- status: in_progress
- priority: P1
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
  - public_state_model（需新增存档字段）
  - event_contract（新增天气事件）
  - resource_id（道韵碎片产出翻倍逻辑）

## Goal

在混沌星（hundun）实现双天气叠加：space_rift（空间裂缝）可与 thunderstorm（雷暴）叠加同时生效。道韵碎片产出×2。

## Scope

### Allowed Paths

- `src/systems/WeatherSystem.ts`
- `src/core/GameState.ts`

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
- `src/systems/WeatherSystem.ts`
- `src/core/GameState.ts`

### Out of Scope

- 不修改非天气相关系统
- 不修改 UI 组件
- 不修改其他星球逻辑

## Dirty Worktree Before Start

```text

```

工作区干净。

## Acceptance

1. 混沌星可同时存在 space_rift 和 thunderstorm 两种天气，包括自然刷新和干预天气
2. 双天气时道韵碎片产出×2
3. 干预天气时如果已有自然天气，两者叠加显示（不覆盖）  
4. 其他星球不支持双天气（单一天气不变）
5. 存档加载后双天气状态正确恢复
6. npm run build 通过

## Implementation Guide

### GameState.ts changes:
1. `WeatherState` 添加 `secondaryWeathers: Record<PlanetId, WeatherType>` 和 `secondaryWeatherRemaining: Record<PlanetId, number>`
2. `Planet` 接口添加 `secondaryWeather: WeatherType` 和 `secondaryWeatherRemaining: number`
3. `createNewPlayerState()` 添加默认值（所有星球 secondaryWeather='normal', secondaryWeatherRemaining=0）

### WeatherSystem.ts changes:
1. `setWeather()` 支持第二个参数 `slot: 'primary' | 'secondary'`，当目标为混沌星且第二个天气有效时设置到对应槽位
2. `getCurrentWeather()` 返回主要天气，新增 `getSecondaryWeather()` 返回次要天气
3. `getEffectiveGatherMultiplier()` 双天气激活时返回两者相乘的倍率（space_rift 2.0 × thunderstorm 1.5 = 3.0，再×2道韵产出 → 文档要求道韵碎片产出×2，即总倍率基础上道韵相关再×2）
4. `getWeatherBuildingEffects()` 双天气时合并两套效果
5. `interveneWeather()` 如果星球已有自然天气且与干预天气不同，设为双天气模式
6. `updateWeatherDurations()` 分别减少 primary 和 secondary 的剩余时间，到期各自清除
7. `reset()` 清理两个槽位
8. 双天气仅在混沌星（hundun）支持，且只在 space_rift + thunderstorm 组合时生效

## Verify Commands

```bash
npm run build
```

## Boundary Check

- Developer 只能修改 `allowed_paths` 和 `.agent/handoff.md`。
- Tester 默认只能写 `.agent/test-report.md`、`.agent/reports/`。

## Notes

- 新增字段需要初始化默认值以保证旧存档加载兼容
- 双天气不要影响其他星球的正常天气逻辑
- 干预天气与自然天气叠加时的交互要清晰（干预不覆盖已有自然天气）
