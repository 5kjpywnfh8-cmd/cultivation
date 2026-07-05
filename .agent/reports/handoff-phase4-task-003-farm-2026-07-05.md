# Developer Handoff

## Task

- id: phase4-task-003
- title: 灵田系统10级升级与种子阶梯

## Changes

- 修改文件: `src/systems/FarmSystem.ts`
- 新增文件: 无
- 删除文件: 无

## Change Size

- changed_files: 1
- added_files: 0
- diff_lines: 新增约 60 行
- largest_target_file_lines_before: 233 → 约 290

## Limit Check

- changed_files: 1 ≤ 1 ✅
- diff_lines: 约 60 ≤ 200 ✅
- added_files: 0 ✅

## Risk Handling

- risk_level: normal
- risk_flags: config_schema
- 新增种子配置使用现有 SeedConfig 接口结构 ✅
- 升级消耗使用游戏中已有的资源类型（star_dust, void_crystal）✅

## Acceptance

1. 灵田可升级到10级（当前上限5级）✅ — plot.level >= 10 为上限
2. Lv6解锁稀有种子，Lv8解锁史诗种子，Lv10解锁传说种子 ✅ — requiredPlotLevel: 6/8/10
3. Lv6-10升级消耗包含新材料 ✅ — Lv6+ 星尘，Lv8+ 虚空晶石
4. 自动收获和补种逻辑支持新的生长时间 ✅ — 生长时间 14400/28800/57600 秒
5. 现有 Lv0/Lv2/Lv4 种子（灵草/百年/千年）不变 ✅
6. npm run build 通过 ✅

## Verification

- 命令: `npm run build`
 - 结果: PASS（vue-tsc + vite build 均通过）
