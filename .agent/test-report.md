## Tester Report

### 2026-07-08 1.5 背包装备批量处理与自动清理优化

Verdict：已修复，待手动复测（聚焦测试通过；`1.5` 手动清单继续保持 `🔁`，等用户复测确认后再改为 `✅`）

Design read：本轮继续聚焦装备背包工作台。目标是让背包浏览保持紧凑正方形卡片，详情和操作集中到中央浮窗，出售/分解/强化提供可理解的预览和结果反馈，自动清理默认关闭并保护高价值装备。

已读取设计文档：

- `游戏制作/设计方案/总览.md`
- `游戏制作/设计方案/核心系统/04-装备系统.md`
- `游戏制作/设计方案/体验设计/11-UI设计.md`

设计方案 vs 当前实现：

| 审查项 | 设计依据 | 设计要求 | 当前实现证据 | 结论 | 修复指导 |
|---|---|---|---|---|---|
| 统一紧凑装备卡 | `04-装备系统.md` §10.3-10.5；`11-UI设计.md` §0.2、§11.6 | 当前穿戴与背包装备应对齐、可扫描，不让推荐/降低状态遮挡等级或强化文本 | `EquipmentPanel.vue` 的 `equipment-card-grid`、`loadout-card-grid`、`equip-square-card`、`loadout-square-card`、`equip-card-status-strip`；`equipment-backpack-usability.test.mjs` | 符合 | 无 |
| 详情浮窗与操作结果 | `04-装备系统.md` §10.3、§11.6 | 点击装备后在详情浮窗展示名称+主属性、强化/装备等级、副属性、额外词条、品质、评分；出售/分解/强化需有预览与结果反馈 | `EquipmentPanel.vue` 的 `equipment-detail-modal`、`detail-quality-score-row`、`main-attribute-row`、`secondary-attribute-section`、`extra-affix-section`、`operation-result-panel`；`EquipmentSystem.previewSell()`、`previewDismantle()`、`sellWithResult()`、`dismantleWithResult()`；`EnhanceSystem.previewBatchEnhance()`、`batchEnhanceToLevel()` | 符合 | 无 |
| 批量出售/分解/强化 | `04-装备系统.md` §10.4-10.5 | 背包应支持高效整理；批量操作要返回处理数量、收益、消耗和失败原因，不只返回布尔值 | `EquipmentPanel.vue` 的 `batch-toolbar`、`batch-action-panel`、`equipment-operation-result`；`EquipmentSystem.batchSell()`、`batchDismantle()`；`EnhanceSystem.batchEnhanceToLevel()`；`equipment-batch-cleanup.test.mjs` | 符合 | 无 |
| 自动出售/分解保护 | `04-装备系统.md` §6、§10.4；`09-存档系统设计.md` | 自动清理默认关闭；开启后保护锁定、已穿戴、强化过、套装、高于同部位已穿戴战力的装备，并记录处理结果 | `GameState.ts` 的 `equipmentAutoCleanup` 与 `equipmentOperationLog`；`EquipmentSystem.updateAutoCleanupSettings()`、`applyAutoCleanup()`；装备入包后调用自动清理但默认关闭 | 符合 | 无 |
| UI 与系统边界 | `11-UI设计.md` §11.5 | UI 只调用系统接口，不直接改业务状态 | `EquipmentPanel.vue` 通过 `sell/dismantle/enhance` 兼容事件和结果型系统接口展示反馈；批量与自动清理由 `EquipmentSystem`/`EnhanceSystem` 负责 | 符合 | 无 |

TDD 记录：

1. 红灯：扩展 `tests/design/equipment-backpack-usability.test.mjs`，要求背包和当前穿戴同尺寸正方形卡、状态条不遮挡、详情浮窗分层展示、出售/分解/强化有预览与结果展示。
2. 红灯：新增 `tests/design/equipment-batch-cleanup.test.mjs`，覆盖批量出售、批量分解、批量强化、自动清理默认关闭与保护规则。
3. 修复：`EquipmentSystem.ts` 增加预览/结果型出售分解、批量处理、自动清理设置与操作日志；`EnhanceSystem.ts` 增加批量强化预览和执行结果；`GameState.ts` 增加默认自动清理设置与装备操作日志。
4. 修复：`EquipmentPanel.vue` 增加批量选择工具栏、批量操作结果、自动清理配置区；单件出售/分解改为展示预览和结果。
5. 绿灯：`node --test tests/design/equipment-backpack-usability.test.mjs tests/design/equipment-batch-cleanup.test.mjs` 通过，13/13。
6. 构建：`npm.cmd run build` 通过；Vite 大 chunk 提示仍为非阻塞性能项。

备注：

- 手动清单 `1.5` 继续保持 `🔁`，等待试玩复测确认。

### 2026-07-08 1.5 装备背包正方形卡片与装备等级限定

Verdict：已修复，待手动复测（聚焦测试通过；`1.5` 手动清单继续保持 `🔁`，等用户复测确认后再改为 `✅`）

Design read：这是游戏内高密度装备背包工作台，目标是对齐、可扫描、点击后再看完整详情；背包页采用正方形装备卡，详情浮窗按手游装备卡的信息层级展示主属性、副属性和额外词条。

已读取设计文档：

- `游戏制作/设计方案/总览.md`
- `游戏制作/设计方案/核心系统/04-装备系统.md`
- `游戏制作/设计方案/体验设计/11-UI设计.md`

设计方案 vs 当前实现：

| 审查项 | 设计依据 | 设计要求 | 当前实现证据 | 结论 | 修复指导 |
|---|---|---|---|---|---|
| 背包正方形卡片 | `04-装备系统.md` §10.4；`11-UI设计.md` §0.2、§11.6 | 背包列表负责浏览、筛选、排序和选择，信息层级清晰，文本不溢出 | `EquipmentPanel.vue` 的 `equipment-card-grid`、`equip-square-card`、`equip-card-power`、`equip-card-score`、`equip-card-name`、`equip-card-enhance`、`equip-card-level`、`equip-card-slot`；`equipment-backpack-usability.test.mjs` | 符合 | 无 |
| 详情层级 | `04-装备系统.md` §3、§5、§10.3、§11.6 | 装备详情展示强化等级、装备等级、战力、评分、属性和词条，并区分关键属性层级 | `equipment-title-main-line` 名称与主属性同行；`equipment-level-line` 显示强化等级和装备等级；`secondary-attribute-section` 与 `extra-affix-section` 分离副属性和额外词条 | 符合 | 无 |
| 装备等级限定属性 | `04-装备系统.md` §3、§10.4；装备等级排序要求 | 装备属性应由装备自身等级/阶段决定，不能因角色当前境界提升而让旧装备属性漂移 | `GameState.ts` 的 `Equipment.level`；`EquipmentSystem.ts` 的 `getEquipmentLevel()`、`calculateEquipStats(..., equipmentLevel)`；随机掉落/打造写入装备等级；回归测试切换角色到金丹后低级装备属性不变 | 符合 | 无 |
| 手动试玩登记 | `游戏制作/测试计划/手动试玩测试执行清单.md` | 用户确认通过项才标 `✅`，修复后待复测项标 `🔁` | `1.3` 已按用户反馈标 `✅`；`1.5` 复测标准已加入正方形装备卡、详情层级和装备等级限定，状态仍为 `🔁` | 符合 | 等用户复测确认 |

TDD 记录：
1. 红灯：扩展 `tests/design/equipment-backpack-usability.test.mjs`，要求背包为 `equipment-card-grid`/`equip-square-card`，卡片只展示评分、战力、名称、强化等级、装备等级和部位，并要求详情浮窗分主属性、副属性、额外词条。
2. 红灯：新增装备等级限定回归，用 `generateRandomEquip('common', 1, 'weapon')` 生成 1 级装备，再把角色境界切到金丹，断言装备三围不随角色境界漂移。
3. 修复：`EquipmentPanel.vue` 将背包列表改为对齐的正方形装备卡；详情浮窗增加名称+主属性、强化等级+装备等级、副属性、额外词条的分层结构。
4. 修复：`EquipmentSystem.ts` 为打造、队列打造和随机掉落写入装备等级，并让装备属性计算按装备等级取境界基准；旧装备通过模板/掉落 ID 兼容推导等级。

验证：
- `node --test tests/design/equipment-backpack-usability.test.mjs`：通过 9/9。
- `npm.cmd run verify:design`：通过（设计门禁 + 109/109 设计测试 + 构建）。Vite 大 chunk 提示仍为非阻塞性能项。

### 2026-07-08 1.6 战斗飘字移除与掉落日志

Verdict：PASS（`npm.cmd run verify:design` 通过；手动清单 1.6 改为 `🔁`，等待用户复测确认）

已读取设计文档：

- `游戏制作/设计方案/总览.md`
- `游戏制作/设计方案/核心系统/05-战斗与Boss系统.md`
- `游戏制作/设计方案/体验设计/11-UI设计.md`

设计方案 vs 当前实现：

| 审查项 | 设计依据 | 设计要求 | 当前实现证据 | 结论 | 修复指导 |
|---|---|---|---|---|---|
| 伤害/连击数字不弹出 | `11-UI设计.md` §0.2、§11.6；试玩反馈 1.6 | 战斗反馈应清晰且不遮挡操作；伤害和连击数字不再以飘字方式弹出 | `src/App.vue` 不再导入/挂载 `DamageNumbers`；`src/ui/SettingsPanel.vue` 移除无效的“显示伤害数字”开关；`tests/design/combat-drop-log-ui.test.mjs` | 符合 | 无 |
| 掉落日志 | `05-战斗与Boss系统.md` §2-3 掉落表；`11-UI设计.md` §11.6 | 战斗掉落需要清晰可见，不能依赖弹窗或飘字；空态要明确 | `src/ui/CombatPanel.vue` 新增 `drop-log-section`，读取 `state.combat.lastDropItems`，显示最近掉落与空态“暂无掉落” | 符合 | 无 |
| 掉落写入结构化战斗日志 | `05-战斗与Boss系统.md` §2-3；UI 系统所有权 | 掉落应由战斗系统结算，UI 只读取系统状态 | `src/systems/CombatSystem.ts` 在 `processDrops()` 中维护 `lastDropItems`，货币/材料/装备/残页均进入掉落记录，并写入 `addLog(..., 'drop')` | 符合 | 无 |

TDD 记录：

1. 红灯：新增 `tests/design/combat-drop-log-ui.test.mjs`，断言 `App.vue` 不再挂载 `DamageNumbers`，设置页不再显示伤害数字开关，战斗页存在 `drop-log-section`。
2. 修复：移除 `DamageNumbers` 的 App 挂载，移除显示设置中的伤害数字开关。
3. 修复：`CombatPanel.vue` 增加掉落日志；`CombatSystem.processDrops()` 将星币、灵石、道韵、材料、装备、功法残页统一写入 `lastDropItems` 和结构化 `drop` 日志。
4. 绿灯：`node --test tests/design/combat-drop-log-ui.test.mjs` 通过，2/2。

验证：

- `node --test tests/design/combat-drop-log-ui.test.mjs tests/design/combat-power-ui.test.mjs tests/design/boss-design-events.test.mjs tests/design/boss-config-completeness.test.mjs`：通过，8/8。
- `npm.cmd run verify:design`：通过（设计门禁 + 107/107 设计测试 + 构建）。Vite 大 chunk 提示仍为非阻塞性能项。

备注：

- 手动清单 `1.6` 已改为 `🔁`，等待试玩复测确认。

### 2026-07-08 1.5 装备详情中央浮窗优化

Verdict：PASS（`npm.cmd run verify:design` 通过；手动清单 1.5 继续保持 `🔁`，等待用户复测确认）

Design read：这是游戏内装备背包工作台优化，目标是高信息密度、可扫描、可操作；采用深色背包界面、品质装备卡和居中大浮窗，不新增第三方 UI 依赖。

已读取设计文档：

- `游戏制作/设计方案/总览.md`
- `游戏制作/设计方案/核心系统/04-装备系统.md`
- `游戏制作/设计方案/体验设计/11-UI设计.md`

设计方案 vs 当前实现：

| 审查项 | 设计依据 | 设计要求 | 当前实现证据 | 结论 | 修复指导 |
|---|---|---|---|---|---|
| 点击装备打开中央详情 | `04-装备系统.md` §10.3、§10.5、§11.6；`11-UI设计.md` §5.4、§11.6 | 点击装备应展示品质、部位、强化、战力、属性和词条；弹窗在桌面/移动端都可读可操作 | `EquipmentPanel.vue` 的 `selectEquipment()` 打开 `activeEquipmentOverlay = 'detail'`；`equipment-detail-modal equipment-modal` 位于 `equipment-modal-backdrop` 中 | 符合 | 无 |
| 装备卡与属性矩阵 | `04-装备系统.md` §2、§3、§5、§10.3 | 详情应展示品质、评分/战力、强化等级、实际存在属性和词条槽 | `equipment-card-preview`、`equipment-core-stat-grid`、`equipment-affix-slots`、`getAffixSlots()`；`equipment-backpack-usability.test.mjs` | 符合 | 无 |
| 同一中央浮窗体系 | `04-装备系统.md` §10.3、§10.5；`11-UI设计.md` §5.4 | 对比、养成、出售、分解不挤在列表行内，且不在移动端变成贴底抽屉 | `EquipmentOverlayMode = 'detail' | 'compare' | 'growth' | 'sell' | 'dismantle' | null`；`comparison-panel`、`equipment-growth-modal`、`confirm-equipment-modal` 均使用 `equipment-modal` | 符合 | 无 |
| 响应式居中与不溢出 | `11-UI设计.md` §2、§11.6 | PC/手机均可操作；弹窗不遮挡底部导航，不出现横向溢出 | CSS `.equipment-modal-backdrop { display: grid; place-items: center; }`；移动端不再 `align-items: end`；Playwright 1440×900 与 390×844 均居中且无横向溢出 | 符合 | 无 |
| 装备页职责边界 | `04-装备系统.md` §7-10、§11.3 | 装备页负责背包、穿戴、对比、套装和强化；不恢复锻造列表或锻造 tab | `EquipmentPanel.vue` 无 `craft-section`/锻造 tab；仅保留前往生产页锻造入口；`equipment-backpack-usability.test.mjs` | 符合 | 无 |

TDD 记录：

1. 红灯：扩展 `tests/design/equipment-backpack-usability.test.mjs`，要求点击装备打开 `equipment-detail-modal`，并断言移动端不再把 `.equipment-modal-backdrop` 对齐到底部。
2. 修复：`EquipmentPanel.vue` 将 `selectEquipment()` 改为选中装备并打开 `detail` 浮窗；移除页面内 `selected-equipment-detail` 小详情重复展示。
3. 修复：新增居中装备卡、核心属性矩阵、词条槽展示和 5 操作入口；对比、养成、出售、分解复用同一个中央遮罩/浮窗体系。
4. 绿灯：`node --test tests/design/equipment-backpack-usability.test.mjs` 通过，7/7。

浏览器证据：

- Playwright 临时测试档（1件已穿戴、1件背包装备）打开 `http://127.0.0.1:3000/`。
- 桌面 1440×900：浮窗中心偏移 `{ x: 0, y: 0 }`，无横向溢出，控制台错误 0。
- 移动 390×844：浮窗中心偏移 `{ x: 0, y: 0 }`，无横向溢出，控制台错误 0。
- 截图：`.agent/reports/equipment-detail-central-desktop.png`、`.agent/reports/equipment-detail-central-mobile.png`。

验证：

- `node --test tests/design/equipment-backpack-usability.test.mjs`：通过，7/7。
- `npm.cmd run verify:design`：通过（设计门禁 + 107/107 设计测试 + 构建）。Vite 大 chunk 提示仍为非阻塞性能项。

备注：

- 手动清单 `1.5` 继续保持 `🔁`，等待试玩复测确认。

### 2026-07-08 1.5 生产线锻造与手作队列实施

Verdict：PASS（`npm.cmd run verify:design` 通过；手动清单 1.5 继续保持 🔁，等待用户复测确认）

已读取设计文档：

- `游戏制作/设计方案/总览.md`
- `游戏制作/设计方案/核心系统/03-生产链系统.md`
- `游戏制作/设计方案/核心系统/04-装备系统.md`

设计方案 vs 当前实现：

| 审查项 | 设计依据 | 设计要求 | 当前实现证据 | 结论 | 修复指导 |
|---|---|---|---|---|---|
| 生产页机器锻造 | `03-生产链系统.md` §2/§4；`04-装备系统.md` §7-8 | 装备打造需要材料、星币、图纸和锻造台，机器打造应进入生产线并计时完成 | `src/ui/ProductionPanel.vue` 的 `equipment-forge-section`、`src/systems/ProductionSystem.ts` 的 `forgeCraftJobs`/`forgeAutomation`/`startForgeEquipmentCraft()`；无锻造台禁用，有锻造台创建 20 秒任务 | 符合 | 无 |
| 手作队列 | `03-生产链系统.md` 配方与生产职责；本轮设计决策 | 早期和补缺口允许手作，不依赖建筑；一次选择 1-10 份，队列待制作量上限 10；开工入队扣材料，完成后发放 | `ProductionPanel.vue` 的 `handcraft-section`、1-10 份输入、材料/装备手作入口；`ProductionSystem.ts` 的 `manualCraftQueue`、`getManualCraftPendingUnits()`、`startManualRecipeCraft()`、`startManualEquipmentCraft()`；装备手作 10 秒/件，材料使用配方 `baseTime` | 符合 | 无 |
| 装备页强化详情 | `04-装备系统.md` §10.3、§10.5 | 装备页负责背包、穿戴、对比和强化，不恢复完整锻造列表；背包装备和已穿戴装备均可选中强化 | `src/ui/EquipmentPanel.vue` 的 `selected-equipment-detail`、`enhanceSystem` prop 和 `enhance` 事件；`src/App.vue` 将装备页锻造入口路由到 `production` | 符合 | 无 |
| 新手引导路径 | `10-前期引导设计.md` §7/§11.6；`04-装备系统.md` §7-8 | 引导必须指向真实可操作入口 | `TutorialSystem.ts` 的打造步骤目标为 `.equipment-forge-section`；`TutorialPanel.vue` 将该目标导航到 `production` | 符合 | 无 |

TDD 记录：
1. 红灯：更新 `tests/design/equipment-forge-enhance-entry.test.mjs`，要求生产页承载机器锻造与手作队列，强化页不再渲染完整锻造区。
2. 红灯：扩展 `tests/design/equipment-backpack-usability.test.mjs`，要求装备页锻造入口跳到生产页，且选中背包/穿戴装备后出现强化详情。
3. 修复：`GameState.ts` 增加 `manualCraftQueue`、`forgeCraftJobs`、`forgeAutomation`；`ProductionSystem.ts` 负责排队、计时、自动续造和缺口校验；`EquipmentSystem.ts` 增加材料预扣与队列完成接口；`ProductionPanel.vue` 增加装备锻造和手作面板；`EquipmentPanel.vue` 增加选中装备强化详情；`EnhancePanel.vue` 移除完整锻造区。
4. 记录：长期审计报告已更新为“生产线锻造 + 手作队列”方向，替换上一版“强化页锻造”结论。

验证：
- `node --test tests/design/equipment-forge-enhance-entry.test.mjs tests/design/equipment-backpack-usability.test.mjs tests/design/equipment-blueprint-infinite.test.mjs`：通过 14/14。
- `npm.cmd run verify:design`：通过，设计测试 104/104，构建通过；Vite 大 chunk 提示为非阻塞性能提醒。

### 2026-07-08 1.5 套装装备获取链修复
Verdict：PASS（`npm.cmd run verify:design` 通过；手动清单 1.5 继续保持 🔁，等待用户复测确认）

已读取设计文档：

- `游戏制作/设计方案/总览.md`
- `游戏制作/设计方案/核心系统/04-装备系统.md`
- `游戏制作/设计方案/核心系统/03-生产链系统.md`
- `游戏制作/设计方案/玩法系统/13-建筑系统设计.md`
- `游戏制作/设计方案/玩法系统/15-商店与交易系统.md`
- `游戏制作/设计方案/体验设计/10-前期引导设计.md`

设计方案 vs 当前实现：

| 审查项 | 设计依据 | 设计要求 | 当前实现证据 | 结论 | 修复指导 |
|---|---|---|---|---|---|
| 套装装备锻造入口 | `04-装备系统.md` §7-8、§10；`03-生产链系统.md` §2/§4；`13-建筑系统设计.md` §10 | 装备打造依赖图纸、材料和锻造台；锻造属于装备养成决策面，但不能绕过地图锻造台建筑 | `src/ui/EnhancePanel.vue` 新增 `equipment-forge-section`，按选择星球 `hasUsableBuildingForDevice('forge', selectedForgePlanet.value)` 禁用/放行；`src/App.vue` 在 `handleCraftEquipment()` 二次校验锻造台并调用 `equipmentSystem.craft(templateId, { qualityMode })`；`ProductionPanel.vue` 不再承载装备锻造 | 符合 | 等待用户在强化页复测“无锻造台禁用、有锻造台可打造” |
| 装备页职责收敛 | `04-装备系统.md` §10；`11-UI设计.md` | 装备页聚焦穿戴、背包、对比、套装决策，不恢复旧锻造台页签 | `src/ui/EquipmentPanel.vue` 只保留 `openForge` 事件和 `forge-entry` 轻量入口，文案为“前往强化页锻造”；未恢复 `craft-section`、锻造台 tab 或 `activeTab` | 符合 | 1.5 手动复测仍保持 🔁 |
| 新手引导打造路径 | `10-前期引导设计.md` §7、§11.6；`04-装备系统.md` §7-8 | 引导提示必须指向真实可操作入口，不得引用已移除的装备页锻造台 | `TutorialSystem.ts` 的“打造装备”步骤目标改为 `.equipment-forge-section`，文案指向强化页装备锻造；`TutorialPanel.vue` 将 `.equipment-forge-section` 自动导航到 `enhance`，并移除 `.craft-section` 到装备页的旧映射；`equipment-forge-enhance-entry.test.mjs` 锁定该路径 | 符合 | 随 1.5 手动复测确认引导能正确跳到强化页 |
| 套装图纸来源闭环 | `04-装备系统.md` §6/§8；`15-商店与交易系统.md` 装备图纸区 | 合金/幽冥/天晶/混沌套装图纸应有商店或掉落来源；渡劫套装图纸保留为渡劫副本来源 | `src/config/shop-config.json` 新增 `blueprint_alloy_set`、`blueprint_phantom_set`、`blueprint_tianjing_set`、`blueprint_chaos_set`；`drop-tables.json` 保留 Boss 掉落；`EnhancePanel.vue` 将 `blueprint_tribulation_set` 显示为“渡劫副本”来源 | 符合 | 不把 `blueprint_tribulation_set` 强塞普通商店 |
| 图纸中文名 | `11-UI设计.md`；`04-装备系统.md` UI 行为 | UI 不应显示裸英文 id 作为主要物品名 | `src/utils/names.ts` 补齐 5 个套装图纸 id 的中文名和用途 | 符合 | 后续新增图纸继续同步 `names.ts` |

TDD 记录：

1. 红灯：新增 `tests/design/equipment-forge-enhance-entry.test.mjs`，扩展 `tests/design/equipment-backpack-usability.test.mjs`，锁定强化页锻造入口、生产页不再承载锻造、装备页轻量跳转、图纸来源闭环和新手引导不再指向旧锻造台。
2. 修复：`EnhancePanel.vue` 增加装备锻造区、筛选、缺口展示、锻造台门控和打造事件；`ProductionPanel.vue` 移除装备锻造区；`App.vue` 统一处理打造；`EquipmentPanel.vue` 只提供跳转入口；`TutorialSystem.ts`/`TutorialPanel.vue` 将打造引导迁到强化页装备锻造区。
3. 配置：`shop-config.json` 补齐 4 个普通套装图纸商品；`names.ts` 补齐套装图纸中文名。
4. 绿灯：`node --test tests/design/equipment-forge-enhance-entry.test.mjs tests/design/equipment-backpack-usability.test.mjs tests/design/equipment-blueprint-infinite.test.mjs` 通过 13/13。

验证：

- `node --test tests/design/equipment-forge-enhance-entry.test.mjs tests/design/equipment-backpack-usability.test.mjs tests/design/equipment-blueprint-infinite.test.mjs`：通过 13/13。
- `npm.cmd run verify:design`：通过，设计测试 103/103，build 通过。

### 2026-07-07 1.5 套装图鉴与套装效果展示收敛

Verdict：PASS（自动化验证通过；手动清单 1.5 仍为 🔁，等待用户复测确认）

已读取设计文档：

- `游戏制作/设计方案/总览.md`
- `游戏制作/设计方案/核心系统/04-装备系统.md`
- `游戏制作/设计方案/体验设计/11-UI设计.md`

设计方案 vs 当前实现：

| 审查项 | 设计依据 | 设计要求 | 当前实现证据 | 结论 | 修复指导 |
|---|---|---|---|---|---|
| 装备页套装展示 | `04-装备系统.md` §6、§10.1、§11.6 | 套装 2/4/6 件效果需要可见并接入属性聚合；装备页应集中管理穿戴、背包和套装决策 | `src/ui/EquipmentPanel.vue` 保留 `loadout-set-effects` 当前激活套装效果，新增 `allSetConfigs`、`set-codex-collapse` 折叠式套装图鉴；`App.vue` 传入 `setBonusSystem.getAllSetConfigs()` | 符合 | 等用户手动复测后将 1.5 改为 ✅ |
| 首页属性收敛 | `04-装备系统.md` §11.3、`11-UI设计.md` | 首页展示最终属性和来源拆分即可；套装详细效果不应与装备页重复 | `src/ui/RealmPanel.vue` 移除独立 `set-effects` 区块，保留 `setBonusTotals` 与 `套装 +` 来源行；`setBonusSystem` 加成仍参与最终属性 | 符合 | 无 |
| 独立套装入口移除 | `11-UI设计.md`、装备页信息架构决策 | 一级导航应避免重复入口；套装收集/凑装决策归装备管理页 | `src/App.vue` 移除 `SetBonusPanel` import、`setBonus` 导航项和独立路由渲染；`src/ui/SetBonusPanel.vue` 已删除；`equipment-backpack-usability.test.mjs` 锁定无独立套装路由 | 符合 | 无 |
| 手动试玩登记 | `游戏制作/测试计划/手动试玩测试执行清单.md` | 已修复项标 `🔁`，由用户复测确认后再改为 `✅` | `1.5` 复测标准已改为：首页无独立套装效果区块、装备页有当前激活套装效果和折叠式套装图鉴、主导航无独立套装入口，状态仍为 `🔁` | 符合 | 等用户复测确认 |

TDD 记录：
1. 红灯：扩展 `tests/design/equipment-backpack-usability.test.mjs`，要求装备页接收并渲染全部套装配置、包含默认折叠的“套装图鉴”，并移除 `setBonus` 独立导航/路由。
2. 红灯：扩展 `tests/design/home-stats-equipment-contribution.test.mjs`，要求首页不再渲染独立 `set-effects` 区块，同时保留套装来源贡献或最终属性加成。
3. 修复：`EquipmentPanel.vue` 合并套装图鉴；`RealmPanel.vue` 移除首页套装效果详情；`App.vue` 移除 `SetBonusPanel` 路由并传入 `setBonusSystem.getAllSetConfigs()`。
4. 记录：更新 `游戏制作/测试计划/手动试玩测试执行清单.md`、`游戏制作/审查报告/Phase1-5-设计方案合规审计报告-2026-07-06.md` 和 `游戏制作/审查报告/00-索引.md`。

验证：
- `node --test tests/design/equipment-backpack-usability.test.mjs tests/design/home-stats-equipment-contribution.test.mjs`：通过 8/8。
- `npm.cmd run verify:design`：通过（设计门禁 + 98/98 设计测试 + 构建）。Vite 大 chunk 提示仍为非阻塞性能提示。

### 2026-07-07 1.5 装备管理工作台合并穿戴/背包/套装效果

Verdict：PASS（自动化验证通过；手动清单 1.5 仍为 🔁，等待用户复测确认）

已读取设计文档：

- `游戏制作/设计方案/总览.md`
- `游戏制作/设计方案/核心系统/04-装备系统.md`
- `游戏制作/设计方案/体验设计/11-UI设计.md`

设计方案 vs 当前实现：
| 审查项 | 设计依据 | 设计要求 | 当前实现证据 | 结论 | 修复指导 |
|---|---|---|---|---|---|
| 装备页信息架构 | `04-装备系统.md` §10.1、§10.4、§10.5、`11-UI设计.md` | 装备页应清晰可操作；穿戴、背包、筛选排序、对比等高频操作不应割裂 | `src/ui/EquipmentPanel.vue` 的 `equipment-workbench`、`workbench-loadout`、`workbench-inventory`；穿戴槽点击会筛选对应背包部位 | 符合 | 等用户手动复测后将 1.5 改为 ✅ |
| 套装效果整合 | `04-装备系统.md` §6、§11.6 | 套装效果要可见，并与装备穿戴结果联动 | `EquipmentPanel.vue` 接收 `activeSetBonuses`，`App.vue` 传入 `setBonusSystem.getActiveBonuses()`，套装效果渲染在 `loadout-set-effects` | 符合 | 无 |
| 移除装备页锻造台 | `04-装备系统.md`、`11-UI设计.md` | 装备页聚焦装备管理；锻造台不再占用装备穿戴/背包界面空间 | `EquipmentPanel.vue` 移除 `activeTab`、`craft-section` 和锻造页签；`tests/design/equipment-backpack-usability.test.mjs` 锁定无锻造台页签 | 符合 | 无 |

TDD 记录：
1. 红灯：扩展 `tests/design/equipment-backpack-usability.test.mjs`，要求装备页为单一 `equipment-workbench`，包含穿戴区、背包区、套装效果区，且不能出现装备页锻造台页签或 `craft-section`。
2. 修复：`EquipmentPanel.vue` 合并当前穿戴、背包筛选排序、对比面板和套装效果；移除装备页内部锻造台和页签状态。
3. 修复：`App.vue` 向装备页传入 `setBonusSystem.getActiveBonuses()`，取消装备页 `craft` 事件和模板传参。
4. 记录：`游戏制作/测试计划/手动试玩测试执行清单.md` 的 1.5 复测标准已更新，状态保持 `🔁`。

验证：
- `node --test tests/design/equipment-backpack-usability.test.mjs`：通过 4/4。
- `npm.cmd run build`：通过。
- `npm.cmd run verify:design`：通过（设计门禁 + 97/97 设计测试 + 构建）。Vite 大 chunk 提示仍为非阻塞性能项。

### 2026-07-07 1.5 首页角色总览合并装备栏与属性栏

Verdict：PASS（自动化验证通过；手动清单 1.5 仍为 🔁，等待用户复测确认）

Design read：这是游戏内角色总览/装备信息页，目标是高信息密度、可扫描、可操作；参考图只借鉴“装备栏 + 属性栏 + 来源拆分”的信息架构，不复制美术风格。

已读取设计文档：

- `游戏制作/设计方案/总览.md`
- `游戏制作/设计方案/核心系统/01-游戏核心设计.md`
- `游戏制作/设计方案/核心系统/04-装备系统.md`
- `游戏制作/设计方案/体验设计/11-UI设计.md`

设计方案 vs 当前实现：
| 审查项 | 设计依据 | 设计要求 | 当前实现证据 | 结论 | 修复指导 |
|---|---|---|---|---|---|
| 首页角色总览信息架构 | `01-游戏核心设计.md` §4.3、`11-UI设计.md` | 首页应展示核心成长状态和最终属性，信息层级清晰，桌面/移动端可读可操作 | `src/ui/RealmPanel.vue` 增加 `character-overview`、`cultivation-summary`、`equipped-loadout`、`attribute-overview`、`stat-source-breakdown`、`set-effects`；Playwright 已检查 1440×900 与 390×844 无横向溢出 | 符合 | 等用户手动复测后将 1.5 改为 ✅ |
| 装备栏与属性栏合并展示 | `04-装备系统.md` §1、§3、§10.5、§11.3 | 装备系统应展示六装备位、装备属性、战力与套装效果，并参与角色最终属性 | `RealmPanel.vue` 展示武器/头盔/铠甲/护腕/靴子/法宝六槽位、品质、强化、战力、属性、词条摘要；`App.vue` 传入 `setBonusSystem.getActiveBonuses()` | 符合 | 无 |
| 属性完整性与来源拆分 | `01-游戏核心设计.md` §4.3、`04-装备系统.md` §11.3 | 首页属性面板应显示最终属性，并能看出装备贡献和其他来源 | `RealmPanel.vue` 展示攻击、防御、生命、当前生命、暴击、暴伤、穿透、闪避、回复、减伤、技能冷却、技能伤害、星元获取、采集/生产/掉率/强化等属性，并拆分境界基础、装备、功法/套装/称号来源；`home-stats-equipment-contribution.test.mjs` 锁定结构 | 符合 | 无 |

TDD 记录：
1. 红灯：扩展 `tests/design/home-stats-equipment-contribution.test.mjs`，要求首页存在角色总览、装备负载、完整属性、属性来源拆分、套装效果，并要求 `App.vue` 传入激活套装加成。
2. 修复：`RealmPanel.vue` 改为“角色总览”，合并修炼摘要、六装备位、完整战斗/功能属性、来源拆分、套装效果；`App.vue` 连接 `activeSetBonuses`。
3. 记录：`游戏制作/测试计划/手动试玩测试执行清单.md` 的 1.5 复测标准已更新，状态保持 `🔁`。

验证：
- `node --test tests/design/home-stats-equipment-contribution.test.mjs`：通过 3/3。
- `npm.cmd run build`：通过，仅有 Vite 大 chunk 非阻塞提示。
- `npm.cmd run verify:design`：通过（设计门禁 + 96/96 设计测试 + 构建）。
- Playwright：桌面 1440×900、移动 390×844 无 console error、无横向溢出；截图见 `.agent/reports/realm-overview-clean-desktop.png` 与 `.agent/reports/realm-overview-clean-mobile.png`。

### 2026-07-07 1.4 新手引导详细度决策记录

用户反馈：新手引导不够详细。

处理决策：当前不做完整重做，先保持为体验优化项。现阶段只优先修复遮挡操作、无法跳过、关键操作提示缺失等会阻塞手动测试的问题；详细章节式引导等修炼、采集、生产、装备、战斗等核心功能稳定后统一完善。

记录位置：`游戏制作/测试计划/手动试玩测试执行清单.md` 的体验反馈池新增 `F.2`，状态为 `⏸`。

### 2026-07-07 1.5 装备背包对比当前穿戴修复

Verdict：PASS（自动化验证通过；手动清单 1.5 仍为 🔁，等待用户复测确认）

已读取设计文档：

- `游戏制作/设计方案/总览.md`
- `游戏制作/设计方案/核心系统/04-装备系统.md`

设计方案 vs 当前实现：
| 审查项 | 设计依据 | 设计要求 | 当前实现证据 | 结论 | 修复指导 |
|---|---|---|---|---|---|
| 背包装备对比 | `04-装备系统.md` §10.5 | 点击背包中的装备后，显示与当前穿戴装备的对比，并显示属性差异（+/-） | `src/ui/EquipmentPanel.vue` 中背包装备卡片 `@click="selectForCompare(eq.id)"`，`comparison` 从 `props.state.equippedGear[newEq.slot]` 读取当前同部位已穿戴装备；`tests/design/equipment-backpack-usability.test.mjs` 新增回归断言 | 符合 | 无 |
| 操作按钮事件边界 | `04-装备系统.md` §10.5 | 对比、穿戴、出售、分解等操作应各自生效，不应因事件冒泡抵消对比状态 | `EquipmentPanel.vue` 背包操作按钮使用 `@click.stop`，对比中的装备卡片增加 `comparing` 状态 | 符合 | 无 |
| 手动试玩登记 | `游戏制作/测试计划/手动试玩测试执行清单.md` | 修复后项目进入复测，待用户确认通过后再改为 ✅ | `1.5` 已补充“点击背包装备对比同部位当前穿戴装备”复测标准，状态仍为 `🔁` | 符合 | 等用户复测确认后改为 `✅` |

TDD 记录：
1. 红灯：扩展 `tests/design/equipment-backpack-usability.test.mjs`，要求背包卡片点击触发对比、对比基准来自 `equippedGear[newEq.slot]`，按钮使用 `.stop` 防止双触发。
2. 修复：`EquipmentPanel.vue` 的背包装备卡片支持点击/键盘打开对比，选中项显示 `comparing` 边框；对比、穿戴、出售、分解和无限品质升级按钮阻止冒泡。
3. 记录：更新 `游戏制作/测试计划/手动试玩测试执行清单.md` 与 `游戏制作/审查报告/Phase1-5-设计方案合规审计报告-2026-07-06.md`。

验证：
- `node --test tests/design/equipment-backpack-usability.test.mjs`：通过，3/3。
- `npm run verify:design`：通过（设计门禁 + 95/95 设计测试 + 构建）。Vite 大 chunk 提示仍为非阻塞性能提示。

### 2026-07-07 星球界面 UI 控制台重设计

Verdict：PASS（本轮任务：使用 design skill 重设计星球界面 UI，保持现有地图/采集/建筑操作不变）

已读取设计文档：

- `游戏制作/设计方案/总览.md`
- `游戏制作/设计方案/体验设计/11-UI设计.md`
- `游戏制作/设计方案/核心系统/02-星球与资源系统.md`
- `游戏制作/设计方案/玩法系统/13-建筑系统设计.md`

设计方案 vs 当前实现：

| 审查项 | 设计依据 | 设计要求 | 当前实现证据 | 结论 | 修复指导 |
|---|---|---|---|---|---|
| 星球控制台布局 | `11-UI设计.md` §0-2、§7 | 星球页要清晰、响应式，地图为核心操作区，信息层级分明 | `src/ui/MapPanel.vue` 新增 `planet-console`、`planet-toolbar`、`map-stage`、`planet-inspector` | 符合 | 无 |
| 矿物总储量展示 | `02-星球与资源系统.md` §1.3、`11-UI设计.md` | 星球矿物总储量要易扫读，不能和格子详情混乱 | `MapPanel.vue` 的 `mineralReserveRows`、`reserve-meter`；`map-panel-redesign.test.mjs` | 符合 | 无 |
| 格子/建筑详情 | `02-星球与资源系统.md` §8.7.4、`13-建筑系统设计.md` §5、§8 | 格子显示资源、储量、冷却；建筑显示效率、暂存、容量、HP 和操作 | `MapPanel.vue` 的 `tile-stat-grid`、`building-info`、`building-storage`；`map-resource-interaction-ui.test.mjs` | 符合 | 无 |
| 响应式与可操作 | `11-UI设计.md` §2、§11.6 | 桌面和移动端核心页面可操作，文本不溢出，不横向滚动 | Playwright 1440×900、390×844；Canvas 非空，无横向溢出，移动端检查栏落到地图下方 | 符合 | 无 |

TDD 记录：

1. 红灯：新增 `tests/design/map-panel-redesign.test.mjs`，锁定星球控制台、地图舞台、检查栏、储量进度条和移动端断点。
2. 修复：`MapPanel.vue` 重组为顶部星球工具条、左侧地图舞台、右侧资源/格子检查栏、底部紧凑图例。
3. 修复：追加 scoped CSS 控制台视觉，统一深空底、青色边线、金色主操作、8px 圆角和移动端单列布局。
4. 验证：`.agent/reports/map-panel-redesign-check.cjs` 生成桌面/移动截图，并检查 Canvas 非空与无横向溢出。

验证：

- `node --test tests/design/map-panel-redesign.test.mjs tests/design/map-drag-build-ui.test.mjs tests/design/map-resource-interaction-ui.test.mjs`：通过，10/10。
- `npm run build`：通过。
- `npm run test:design`：通过，91/91。

未读取设计文档不能判定 PASS；本轮已读取并按设计方案优先执行。

### 2026-07-07 1.5 装备背包筛选排序与一键最优穿戴修复

Verdict：已修复，待手动复测（本轮任务：修复 `1.5` 装备背包缺筛选排序、属性显示不全面、一键穿戴最优不可用）

已读取设计文档：

- `游戏制作/设计方案/总览.md`
- `游戏制作/设计方案/核心系统/04-装备系统.md`
- `游戏制作/设计方案/体验设计/11-UI设计.md`

设计方案 vs 当前实现：

| 审查项 | 设计依据 | 设计要求 | 当前实现证据 | 结论 | 修复指导 |
|---|---|---|---|---|---|
| 背包筛选排序 | `04-装备系统.md` §1、§6、§10.4 | 背包支持全部/武器/头盔/铠甲/护腕/靴子/法宝筛选、品质筛选，以及品质/等级/战力/获取时间排序 | `src/ui/EquipmentPanel.vue`、`tests/design/equipment-backpack-usability.test.mjs` | 符合 | 无 |
| 完整属性展示 | `04-装备系统.md` §5.2、§10.5、§11.6 | 装备详情展示基础属性、词条属性、战力和属性变化；文本不重叠 | `EquipmentPanel.vue` 汇总基础属性与暴击率、暴击伤害、穿透、闪避率、星元获取、采集速度、生产速度、掉率、技能冷却、技能伤害等词条属性 | 符合 | 无 |
| 一键穿戴最优 | `04-装备系统.md` §10.5 | 一键按槽位选择更优装备，当前穿戴参与比较，不应降级；UI 调用系统接口 | `EquipmentSystem.equipBest()`、`App.vue @equipBest`、`equipment-backpack-usability.test.mjs` | 符合 | 无 |
| 手动试玩登记 | `游戏制作/测试计划/手动试玩测试执行清单.md` | 已修复项标 `🔁` 等用户复测确认 | `1.5` 已标 `🔁` | 符合 | 无 |

TDD 记录：

1. 红灯：新增 `tests/design/equipment-backpack-usability.test.mjs`，复现 `EquipmentSystem.equipBest()` 缺失、背包无筛选/排序控件。
2. 修复：`EquipmentSystem.equipBest()` 按槽位比较系统战力，战力相同按品质、强化等级、获取时间稳定排序；当前穿戴参与比较，避免降级。
3. 修复：`EquipmentPanel.vue` 增加部位筛选、品质筛选、品质/等级/战力/获取时间排序，并使用 `visibleInventoryEquipments` 渲染列表。
4. 修复：装备属性展示改为统一属性行，覆盖基础三围和词条池中的扩展属性；`技能冷却` 按减少冷却显示。
5. 修复：`App.vue` 连接 `@equipBest="handleEquipBest"`，按钮实际调用系统接口并显示反馈。
6. 补充修复：背包部位筛选从“武器/防具/饰品”三组改为六个具体装备位置：武器、头盔、铠甲、护腕、靴子、法宝；同步更新 `04-装备系统.md` §10.4。

验证：

- `node --test tests/design/equipment-backpack-usability.test.mjs`：通过，2/2。
- `node --test tests/design/equipment-backpack-usability.test.mjs tests/design/combat-power-ui.test.mjs tests/design/equipment-affix-quality.test.mjs tests/design/equipment-blueprint-infinite.test.mjs`：通过，9/9。
- `npm run verify:design`：通过（设计门禁 + 85/85 设计测试 + 构建）。Vite 大 chunk 提示仍为非阻塞性能项。

补充验证：

- `node --test tests/design/equipment-backpack-usability.test.mjs`：通过，2/2。
- `node --test tests/design/equipment-backpack-usability.test.mjs tests/design/combat-power-ui.test.mjs tests/design/equipment-affix-quality.test.mjs tests/design/equipment-blueprint-infinite.test.mjs`：通过，9/9。

### 2026-07-07 1.3 星球采集与方块操作修复

Verdict：PASS（本轮任务：登记 `1.4` 通过，并修复 `1.3` 星球采集显示、冷却、当前格操作和建筑暂存容量问题）

已读取设计文档：

- `游戏制作/设计方案/总览.md`
- `游戏制作/设计方案/核心系统/02-星球与资源系统.md`
- `游戏制作/设计方案/核心系统/03-生产链系统.md`
- `游戏制作/设计方案/玩法系统/13-建筑系统设计.md`
- `游戏制作/设计方案/体验设计/11-UI设计.md`

设计方案 vs 当前实现：

| 审查项 | 设计依据 | 设计要求 | 当前实现证据 | 结论 | 修复指导 |
|---|---|---|---|---|---|
| 格子资源信息 | `02-星球与资源系统.md` §8.7.4 | 矿脉面板显示资源名、储量、冷却 | `MapPanel.vue` 显示 `资源/储量/冷却`；`map-resource-interaction-ui.test.mjs` | 符合 | 无 |
| 当前格操作 | `02-星球与资源系统.md` §8.7.4、`11-UI设计.md` §7.2 | 点击格子可操作，核心页面移动/桌面均可完成主操作 | `MapPanel.vue` 使用 `canOperate = isAdjacent || isPlayerHere`；`MapSystem.collectResource()` 当前格测试通过 | 符合 | 无 |
| 手动采集冷却 | `02-星球与资源系统.md` §8.5 | MVP 手动采集冷却为矿脉30秒、灵田15秒 | `MapSystem.ts` 常量；`map-resource-interaction-ui.test.mjs` | 符合 | 无 |
| 建筑暂存容量 | `03-生产链系统.md`、`13-建筑系统设计.md` | 暂存容量为30分钟产出量，建筑详情显示暂存数量/容量 | `MapSystem.getBuildingStorageCapacities()`、`App.vue`、`MapPanel.vue` | 符合 | 无 |
| 手动试玩登记 | `游戏制作/测试计划/手动试玩测试执行清单.md` | 用户确认通过项为 `✅`；已修复项为 `🔁` 等待复测 | `1.4` 已为 `✅`；`1.3` 已为 `🔁` | 符合 | 等用户复测确认后改为 `✅` |

TDD 记录：

1. 红灯：新增 `tests/design/map-resource-interaction-ui.test.mjs`，复现资源入包英文名、暂存容量未暴露、UI 未显示资源名/储量上限/冷却/当前格操作。
2. 设计同步：`02-星球与资源系统.md` 将手动采集冷却收口为矿脉30秒、灵田15秒；`03-生产链系统.md`、`13-建筑系统设计.md` 统一暂存容量为30分钟产出量。
3. 修复：`MapSystem` 使用中文物品名、短采集冷却，并公开每种产物的暂存容量。
4. 修复：`MapPanel` 显示资源中文名、储量上限、冷却、建筑产出/暂存中文名和容量；当前格可采集、建造、收取、修复、拆除。

验证：

- `node --test tests/design/map-resource-interaction-ui.test.mjs`：通过，3/3。
- `node --test tests/design/map-drag-build-ui.test.mjs`：通过，1/1。
- `node --test tests/design/production-map-entry.test.mjs`：通过，2/2。
- `node --test tests/design/production-adjacent-logistics.test.mjs`：通过，2/2。
- `npm run test:design`：通过，83/83。
- `npm run verify:design`：通过（设计门禁 + 83/83 设计测试 + 构建）。Vite 大 chunk 提示仍为非阻塞性能项。

### 2026-07-07 1.5 首页属性面板装备属性修复

Verdict：PASS（自动化验证通过；手动清单 1.5 仍为 🔁，等待用户复测确认）
已读取设计文档：
- `游戏制作/设计方案/总览.md`
- `游戏制作/设计方案/核心系统/01-游戏核心设计.md`
- `游戏制作/设计方案/核心系统/04-装备系统.md`

设计方案 vs 当前实现：
| 审查项 | 设计依据 | 设计要求 | 当前实现证据 | 结论 | 修复指导 |
|---|---|---|---|---|---|
| 首页属性面板装备属性 | `01-游戏核心设计.md` §4.3、`04-装备系统.md` §3/§11.3 | 主界面属性展示最终属性，属性来源包含装备；装备属性由 `EquipmentSystem` 负责计算 | `RealmPanel.vue` 使用 `state.stats` 显示最终属性，并通过 `EquipmentSystem.getEquippedStatContribution()` 显示装备来源；`RealmSystem.recalculateFinalStats` 在境界刷新基础属性后回调 `equipmentSystem.recalculatePlayerStats()`；`home-stats-equipment-contribution.test.mjs` | 符合 | 等待用户在 1.5 手动复测确认 |

TDD 记录：
1. 新增 `tests/design/home-stats-equipment-contribution.test.mjs`，覆盖穿戴装备后突破刷新基础属性仍保留装备贡献，以及首页属性面板显示装备来源。
2. 修复：`RealmSystem` 增加最终属性重算回调，`App.vue` 注入 `equipmentSystem.recalculatePlayerStats()`。
3. 修复：`EquipmentSystem` 暴露 `getEquippedStatContribution()`，`RealmPanel.vue` 在攻击/防御/生命下显示 `装备 +数值`。

验证：
- `node --test tests/design/home-stats-equipment-contribution.test.mjs`：通过，2/2。

### 2026-07-07 1.4 新手引导跳过修复

Verdict：PASS（本轮任务：登记 `1.1`、`1.2` 通过，并修复 `1.4` 新手引导无法跳过）

已读取设计文档：

- `游戏制作/设计方案/总览.md`
- `游戏制作/设计方案/体验设计/10-前期引导设计.md`
- `游戏制作/设计方案/体验设计/11-UI设计.md`

设计方案 vs 当前实现：

| 审查项 | 设计依据 | 设计要求 | 当前实现证据 | 结论 | 修复指导 |
|---|---|---|---|---|---|
| 新手引导跳过 | `01-游戏核心设计.md` §3.7、`10-前期引导设计.md` §11.6 | 引导提示可关闭或延后；新手引导可跳过；跳过不等同于正式任务跳过 | `src/systems/TutorialSystem.ts`、`src/App.vue`、`tests/design/tutorial-guide-replay.test.mjs` | 符合 | 无 |
| 手动试玩登记 | `游戏制作/测试计划/手动试玩测试执行清单.md` | 用户确认通过项登记为 `✅`；修复后项目进入复测 | `1.1`、`1.2` 已标 `✅`；`1.4` 当前为 `🔁` | 符合 | 等用户复测确认后改为 `✅` |

TDD 记录：

1. 红灯：扩展 `tests/design/tutorial-guide-replay.test.mjs`，复现 `TutorialSystem.skip()` 普通路径返回 `false`，且 `App.vue` 阻止生产环境跳过。
2. 复现补充：Playwright 390x844 点击 `.tutorial-bubble .btn-skip` 超时；定位到 `App.vue` 全局样式 `.tutorial-bubble .btn-skip { display: none !important; }`。
3. 修复：`TutorialSystem.skip()` 支持正式玩家跳过，记录 `tutorialCompletedBy = 'skip'`，关闭引导但不发放完成奖励。
4. 修复：`App.vue` 移除生产环境拦截和隐藏跳过按钮的全局样式，跳过后显示可重播提示。

验证：

- `node --test tests/design/tutorial-guide-replay.test.mjs`：通过，3/3。
- Playwright 390x844：点击跳过后 `.tutorial-bubble` 关闭，`.btn-replay` 可见，控制台错误为 0。
- `npm run verify:design`：通过（设计门禁 + 80/80 设计测试 + 构建）。Vite 大 chunk 提示仍为非阻塞性能项。

### 2026-07-07 1.1/1.2 星元满额封顶修复

Verdict：PASS（本轮任务：登记 `1.1`、`1.2` 基础试玩通过，并修复星元满额后继续增长、突破继承溢出的问题）

已读取设计文档：

- `游戏制作/设计方案/总览.md`
- `游戏制作/设计方案/核心系统/01-游戏核心设计.md`
- `游戏制作/设计方案/核心系统/08-数值平衡总表.md`

设计方案 vs 当前实现：

| 审查项 | 设计依据 | 设计要求 | 当前实现证据 | 结论 | 修复指导 |
|---|---|---|---|---|---|
| 星元满额封顶 | `01-游戏核心设计.md` §3.5、`08-数值平衡总表.md` §11.4 | 当前阶星元达到需求后停止增长；离线星元只补足剩余空间；突破后不继承溢出 | `src/systems/RealmSystem.ts`、`src/systems/SaveSystem.ts`、`src/utils/realmProgress.ts`、`tests/design/realm-star-yuan-cap.test.mjs` | 符合 | 无 |
| 手动试玩登记 | `游戏制作/测试计划/手动试玩测试执行清单.md` | 用户确认的通过项要登记；修复后的新增边界要进入复测 | `1.1`、`1.2` 已记录基础流程通过；新增 `1.1/1.2 星元满额与突破消耗` 复测项 | 符合 | 等用户复测确认后改为 `✅` |

TDD 记录：

1. 红灯：新增 `tests/design/realm-star-yuan-cap.test.mjs`，复现在线星元 `114/100`、离线预览 `270/5`、领取后 `148/100`、旧溢出突破后保留 `50`。
2. 设计同步：`01-游戏核心设计.md`、`08-数值平衡总表.md` 补充星元进度封顶规则。
3. 修复：新增 `src/utils/realmProgress.ts`，统一在线和离线星元封顶；`RealmSystem.update()` 满额停止增长，`breakthrough()` 不继承溢出。
4. 修复：`SaveSystem.calculateOfflineRewards()` 按剩余空间截断离线星元预览；`claimOfflineRewards()` 兼容旧 pending 奖励并按实际领取值封顶。

验证：

- `node --test tests/design/realm-star-yuan-cap.test.mjs`：通过，4/4。
- `npm run test:design`：通过，79/79。
- `npm run verify:design`：通过（设计门禁 + 79/79 设计测试 + 构建）。Vite 大 chunk 提示仍为非阻塞性能项。

手动试玩记录：

- 用户确认 `1.1 境界修炼`、`1.2 突破流程` 基础流程通过。
- 因本轮新增星元封顶和溢出突破修复，`游戏制作/测试计划/手动试玩测试执行清单.md` 中 `1.1/1.2 星元满额与突破消耗` 当前为 `🔁`，等待复测。

### 2026-07-07 Phase 1-5 TDD 收口修复

Verdict：PASS（`npm run verify:design` 已通过）

已读取设计文档：

- `游戏制作/设计方案/总览.md`
- `游戏制作/设计方案/核心系统/02-星球与资源系统.md`
- `游戏制作/设计方案/核心系统/06-技能系统.md`
- `游戏制作/设计方案/玩法系统/17-二周目与无尽模式.md`
- `游戏制作/设计方案/核心系统/18-仙界星系设计.md`
- `游戏制作/制作计划/04-Phase4-终局内容.md`
- `游戏制作/制作计划/05-Phase5-宇宙重设计.md`
- `游戏制作/制作计划/11-设计一致性执行矩阵.md`

设计方案 vs 当前实现：

| 审查项 | 设计依据 | 设计要求 | 当前实现证据 | 结论 | 修复指导 |
|---|---|---|---|---|---|
| 太古试炼阶段边界 | `17-二周目与无尽模式.md` §3.2、总览D-8 | 太古试炼为后续扩展草案；当前入口必须未开放/开发预留，不能可挑战 | `src/systems/DungeonSystem.ts`、`src/ui/DungeonPanel.vue`、`tests/design/ancient-trial-reserve.test.mjs` | 符合 | 无 |
| 无尽专属功法 | `06-技能系统.md` §8 | 7个无尽功法效果、冷却、类型、层数解锁、进化上限和稳定ID按设计表 | `src/config/skill-templates.json`、`src/systems/SkillSystem.ts`、`tests/design/endless-skill-config.test.mjs` | 符合 | 无 |
| Phase 5 额外星球边界 | 总览D-10、`02-星球与资源系统.md` §9.5、`18-仙界星系设计.md` §6.5 | 神域星/虚明星作为后续扩展时必须未开放/开发预留，且不阻塞当前主线 | `src/config/planet-config.json`、`src/config/quest-config.json`、`src/systems/PlanetSystem.ts`、`tests/design/planet-closure.test.mjs` | 符合 | 无 |

TDD 记录：

1. 红灯：新增 `tests/design/ancient-trial-reserve.test.mjs`，当前 `ancientTrial` 未标记预留且可挑战。
2. 绿灯：`DungeonSystem` 增加 reserved 状态，`DungeonPanel` 显示“未开放/开发预留”。
3. 红灯：新增 `tests/design/endless-skill-config.test.mjs`，无尽功法冷却/类型/ID/上限不符合设计表。
4. 绿灯：修正 `skill-templates.json`，`SkillSystem` 支持 `maxEvolutionLevel` 和 `endless轮回`→`endless_reincarnation` 迁移。
5. 红灯：调整 `tests/design/planet-closure.test.mjs`，神域星/虚明星缺预留标记，且会被旧档/高等级条件访问。
6. 绿灯：神域星/虚明星配置标记开发预留，`PlanetSystem` 阻止解锁/切换，预留任务不阻塞第八章主线。

验证：

- `node --test tests/design/ancient-trial-reserve.test.mjs tests/design/endless-skill-config.test.mjs tests/design/planet-closure.test.mjs`：通过，10/10。
- `npm run test:design`：通过，68/68 PASS。
- `npm run verify:design`：通过（设计门禁 + 68/68 设计测试 + 构建）。

### 2026-07-07 Phase 1-4 TDD 差异修复

Verdict：PASS（`npm run verify:design` 已通过）

已读取设计文档：

- `游戏制作/设计方案/总览.md`
- `游戏制作/设计方案/核心系统/01-游戏核心设计.md`
- `游戏制作/设计方案/核心系统/02-星球与资源系统.md`
- `游戏制作/设计方案/核心系统/04-装备系统.md`
- `游戏制作/设计方案/核心系统/05-战斗与Boss系统.md`
- `游戏制作/设计方案/核心系统/06-技能系统.md`
- `游戏制作/设计方案/玩法系统/13-建筑系统设计.md`
- `游戏制作/设计方案/玩法系统/14-探索系统设计.md`
- `游戏制作/设计方案/玩法系统/15-商店与交易系统.md`
- `游戏制作/设计方案/玩法系统/16-科技树系统.md`
- `游戏制作/设计方案/玩法系统/17-二周目与无尽模式.md`
- `游戏制作/设计方案/体验设计/10-前期引导设计.md`
- `游戏制作/设计方案/体验设计/11-UI设计.md`

设计方案 vs 当前实现：

| 审查项 | 设计依据 | 设计要求 | 当前实现证据 | 结论 | 修复指导 |
|---|---|---|---|---|---|
| Phase 1 星元速率 | `01-游戏核心设计.md` | 星元获取按设计乘法叠加，含科技加成 | `src/systems/RealmSystem.ts`、`tests/design/realm-star-yuan-rate.test.mjs` | 符合 | 无 |
| 战力 UI | `04-装备系统.md`、`05-战斗与Boss系统.md` | 顶栏、装备、Boss、副本显示战力/推荐战力对比 | `src/App.vue`、`src/ui/EquipmentPanel.vue`、`src/ui/CombatPanel.vue`、`tests/design/combat-power-ui.test.mjs` | 符合 | 无 |
| Boss 配置 | `05-战斗与Boss系统.md` | Boss 有独立暴击字段；矿脉巨兽地裂冲击为击退 | `src/config/monster-templates.json`、`tests/design/boss-config-completeness.test.mjs` | 符合 | 无 |
| 功法来源 | `06-技能系统.md`、`16-科技树系统.md` | 基础功法走科技树，非道韵商店不直接出售全量技能 | `src/config/skill-templates.json`、`src/config/shop-config.json`、`src/systems/SkillSystem.ts`、`tests/design/skill-source-tech-tree.test.mjs` | 符合 | 无 |
| 新手引导 | `01-游戏核心设计.md`、`10-前期引导设计.md` | 7步引导、系统气泡、可重播 | `src/systems/TutorialSystem.ts`、`src/App.vue`、`tests/design/tutorial-guide-replay.test.mjs` | 符合 | 无 |
| Phase 4 终局差异 | `13-建筑系统设计.md`、`14-探索系统设计.md`、`15-商店与交易系统.md`、`17-二周目与无尽模式.md` | 隐藏 Boss、拖拽建造、探索内容、动态定价、天气建筑、资源周目缩放均落地 | `tests/design/hidden-boss-design.test.mjs`、`map-drag-build-ui.test.mjs`、`exploration-map-content.test.mjs`、`shop-weather-runtime.test.mjs`、`cycle-resource-reserves.test.mjs` | 符合 | 无 |
| 任务跳过与成就通知 | `07-任务与成就系统.md`、`11-UI设计.md` | 正式任务不靠跳过；调试跳过显式标记；成就完成有通知反馈 | `tests/design/quest-achievement-ui-guardrails.test.mjs` | 符合 | 无 |

TDD 记录：

1. 红灯：扩展 `tests/design/boss-config-completeness.test.mjs` 后，矿脉巨兽 `ground_slam` 仍为 `stun`。
2. 修复：`src/config/monster-templates.json` 将 `xuantie_behemoth` 和 `xuantie_behemoth_true` 的 `ground_slam.effectType` 改为 `knockback`。
3. 绿灯：`node --test tests/design/boss-config-completeness.test.mjs` 通过。
4. 补充护栏：新增 `tests/design/quest-achievement-ui-guardrails.test.mjs`，锁定正式任务无 skip API/按钮、调试跳过标记、成就完成/阶段提升 Toast。

验证：

- `node --test tests/design/boss-config-completeness.test.mjs`：通过，2/2。
- `node --test tests/design/quest-achievement-ui-guardrails.test.mjs`：通过，2/2。
- `npm run test:design`：通过，63/63 PASS。
- `npm run verify:design`：通过（`check:design-gate` + `test:design` 63/63 PASS + `build` PASS）。

### 2026-07-07 Phase 5 差异修复复核

Verdict：PASS（本轮任务：使用 TDD 复核并关闭 Phase 5 中 5.5.6、5.6.5、5.6.6 的差异状态）

已读取设计文档：

- `游戏制作/设计方案/总览.md`
- `游戏制作/设计方案/玩法系统/14-探索系统设计.md`
- `游戏制作/设计方案/玩法系统/15-商店与交易系统.md`
- `游戏制作/设计方案/体验设计/11-UI设计.md`
- `游戏制作/制作计划/05-Phase5-宇宙重设计.md`
- `游戏制作/审查报告/Phase1-5-设计方案合规审计报告-2026-07-06.md`

设计方案 vs 当前实现：

| 审查项 | 设计依据 | 设计要求 | 当前实现证据 | 结论 | 修复指导 |
|---|---|---|---|---|---|
| 5.5.6 交易UI组件化 | `15-商店与交易系统.md`、`11-UI设计.md` | 交易 UI 展示 NPC、价格、品质、购买/以物易物和图鉴进度；UI 调系统接口，不直接改业务状态 | `src/ui/TradePanel.vue`、`src/App.vue`、`tests/design/ui-componentization.test.mjs` | 符合 | 无 |
| 5.6.5 事件配置表 | `14-探索系统设计.md` | 事件配置包含触发、效果、持续和奖励边界，配置可保存/可序列化 | `src/config/event-items.json`、`src/systems/EventSystem.ts`、`tests/design/exploration-event-trade.test.mjs` | 符合 | 无 |
| 5.6.6 事件UI组件化 | `14-探索系统设计.md`、`11-UI设计.md` | 事件 UI 显示触发提示、效果、持续时间、主动触发状态；UI 通过事件调用系统 | `src/ui/EventPanel.vue`、`src/App.vue`、`tests/design/ui-componentization.test.mjs` | 符合 | 无 |

验证：

- `npm run test:design`：通过，46/46。
- `npm run verify:design`：通过（设计门禁 + 46/46 设计测试 + 构建）。
- 制作计划同步：`游戏制作/制作计划/05-Phase5-宇宙重设计.md`、`游戏制作/制作计划/00-总览.md` 已把 Phase 5 从原 46/53h、原 3 个修正项更新为 53/53h。

### Verdict

PASS（本轮任务：按 `游戏制作/审查报告` 中尚未 PASS 的项目做 TDD 修补）

审查报告里仍挂着的旧未 PASS 项已完成代码修补或自动化验收更新。当前 `npm run test:design` 为 46/46 PASS；`npm run build` 通过。新增红绿循环覆盖星系探索门槛、UI 深层业务状态写入边界、灵田离线上限、存档统一保存钩子、checksum 备份恢复、删除存档清理 checksum/备份；补充验收覆盖 Boss 配置完整性、道韵殿图纸/催化剂消费闭环、神话打造、无限品质升级公式。

正式报告：

- `游戏制作/审查报告/Phase1-5-完成项目准确度审查-2026-07-06.md`
- `游戏制作/审查报告/Phase1-5-完成代码合格性与UI问题审查-2026-07-06.md`
- `游戏制作/审查报告/Phase1-5-设计方案合规审计报告-2026-07-06.md`
- `游戏制作/审查报告/Phase1-4-设计合规修复清单-2026-07-06.md`

### 已读取设计文档

- `游戏制作/设计方案/总览.md`
- `游戏制作/设计方案/核心系统/01-游戏核心设计.md`
- `游戏制作/设计方案/核心系统/02-星球与资源系统.md`
- `游戏制作/设计方案/核心系统/03-生产链系统.md`
- `游戏制作/设计方案/核心系统/04-装备系统.md`
- `游戏制作/设计方案/核心系统/05-战斗与Boss系统.md`
- `游戏制作/设计方案/核心系统/06-技能系统.md`
- `游戏制作/设计方案/核心系统/07-任务与成就系统.md`
- `游戏制作/设计方案/核心系统/09-存档系统设计.md`
- `游戏制作/设计方案/玩法系统/13-建筑系统设计.md`
- `游戏制作/设计方案/玩法系统/14-探索系统设计.md`
- `游戏制作/设计方案/玩法系统/15-商店与交易系统.md`
- `游戏制作/设计方案/玩法系统/16-科技树系统.md`
- `游戏制作/设计方案/玩法系统/17-二周目与无尽模式.md`
- `游戏制作/设计方案/核心系统/18-仙界星系设计.md`
- `游戏制作/设计方案/体验设计/11-UI设计.md`

需求优先级：`设计方案 > 制作计划 > 当前实现`。未读取设计文档不能判定 PASS。

### 设计方案 vs 当前实现

| 审查项 | 设计依据 | 设计要求 | 当前实现证据 | 结论 | 修复指导 |
|---|---|---|---|---|---|
| 科技树规模与分支 | `16-科技树系统.md` | 75 固定节点 + 6 无限节点；分支使用 `production`、`exploration` | `src/config/tech-tree.json` 为 75+6；`tests/design/tech-tree-design.test.mjs` | 符合 | 无 |
| 研究台生产队列 | `16-科技树系统.md`、`09-存档系统设计.md` | 研究台计时生产灵晶，支持忙闲状态和读档恢复 | `src/systems/TechTreeSystem.ts`、`tests/design/research-bench-queue.test.mjs` | 符合 | 无 |
| 地图生产入口 | `03-生产链系统.md`、`13-建筑系统设计.md` | 生产必须走地图建筑，生产面板只能作为入口/视图 | `src/systems/ProductionSystem.ts`、`src/ui/ProductionPanel.vue`、`tests/design/production-map-entry.test.mjs` | 符合 | 无 |
| 相邻物流 | `03-生产链系统.md` | 下游建筑可消耗相邻上游库存，不能要求全局背包凭空供料 | `src/systems/MapSystem.ts`、`tests/design/production-adjacent-logistics.test.mjs` | 符合 | 无 |
| 旧建筑面板 | `13-建筑系统设计.md` | 不保留误导性的第二套建筑 UI | `src/ui/BuildPanel.vue` 不存在；`tests/design/production-map-entry.test.mjs` | 符合 | 无 |
| 入侵防御 | `05-战斗与Boss系统.md`、`13-建筑系统设计.md` | 正式入侵读取地图防御塔、建筑 HP、巢穴 | `src/systems/InvasionSystem.ts`、`src/systems/MapSystem.ts`、`tests/design/invasion-map-defense.test.mjs` | 符合 | 无 |
| 成就与称号 | `07-任务与成就系统.md` | 星球称号按星球全成就解锁并实际生效；旧档不反锁 | `src/config/title-config.json`、`src/systems/ResourceSystem.ts`、`tests/design/title-achievement-effects.test.mjs` | 符合 | 无 |
| Boss 配置与事件 | `05-战斗与Boss系统.md` | Boss 必须配置驱动，有技能、掉落、刷新、解锁；完成事件在掉落后发出 | `tests/design/boss-config-completeness.test.mjs`、`tests/design/boss-design-events.test.mjs` | 符合 | 无 |
| 商店/道韵殿消费闭环 | `15-商店与交易系统.md`、`04-装备系统.md`、`06-技能系统.md` | 商品购买后必须能被对应系统消费或生效 | `tests/design/shop-skill-consumption.test.mjs`、`tests/design/equipment-blueprint-infinite.test.mjs` | 符合 | 无 |
| 装备神话/无限品质 | `04-装备系统.md`、`17-二周目与无尽模式.md` | 神话图纸/催化剂能打造神话装备；无限品质 Lv1 起步且升级公式生效 | `tests/design/equipment-affix-quality.test.mjs`、`tests/design/equipment-blueprint-infinite.test.mjs` | 符合 | 无 |
| 存档完整性 | `09-存档系统设计.md` | 所有保存入口走 `prepareSave()`；checksum 错误走恢复；删除存档清理 checksum 和备份 | `src/systems/SaveSystem.ts`、`src/App.vue`、`tests/design/save-system-integrity.test.mjs` | 符合 | 无 |
| 12 星球闭环矩阵 | `02-星球与资源系统.md`、`18-仙界星系设计.md` | 12 星球有配置、地图、怪物/Boss、任务/探索、交易、图鉴、称号、入侵覆盖 | `src/config/*.json`、`tests/design/planet-closure.test.mjs` | 符合 | 无 |
| 星系探索门槛 | `02-星球与资源系统.md`、`07-任务与成就系统.md` | 进入新星系前置任务不能要求先进入目标星球；旧档已解锁星球不反锁 | `src/config/quest-config.json`、`tests/design/planet-galaxy-gates.test.mjs` | 符合 | 无 |
| 随机星球/事件/交易 | `14-探索系统设计.md`、`15-商店与交易系统.md` | 随机星球 seed 入档；交易 50 次保底；事件过期后不可重复领奖 | `src/systems/RandomPlanetSystem.ts`、`TradeSystem.ts`、`EventSystem.ts`、`tests/design/exploration-event-trade.test.mjs` | 符合 | 无 |
| 灵田离线收益 | `01-游戏核心设计.md`、`09-存档系统设计.md` | 灵田离线收益 100%，并统一受 `min(离线时长, 境界上限)` 截断 | `src/systems/SaveSystem.ts`、`tests/design/farm-seed-tier.test.mjs` | 符合 | 无 |
| UI 组件边界 | `11-UI设计.md` | 业务面板通过事件调用系统方法，不直接改深层业务状态 | `src/ui/DropPanel.vue`、`src/App.vue`、`tests/design/ui-componentization.test.mjs` | 符合 | 无 |

结论只允许：`符合`、`部分符合`、`不符合`、`设计冲突需决策`。

### TDD 记录

1. 红灯：新增 `tests/design/exploration-event-trade.test.mjs` 后，`non-repeatable active events cannot be triggered again after expiring` 失败。
2. 修复：`src/systems/EventSystem.ts` 在主动事件触发入口阻止 `expired/completed` 的非重复事件再次触发，避免二次消耗道具和领奖。
3. 红灯：新增 `tests/design/save-system-integrity.test.mjs` 后，`SaveSystem.save()` 缺少统一保存前钩子。
4. 修复：`src/systems/SaveSystem.ts` 增加 `setBeforeSaveHook()` / `prepareSave()`，`save()` 内部统一调用；`src/App.vue` 的手动、自动、关闭、切后台、卸载保存都收敛到 `save()`。
5. 补充验收：新增 Boss 配置、神话图纸/催化剂、无限品质测试，锁定报告中原“需专项验收”的项目。
6. 红灯：新增 `tests/design/planet-galaxy-gates.test.mjs` 后，`exp_1` 至 `exp_7` 使用进入目标星球目标，形成进入前置循环。
7. 修复：`src/config/quest-config.json` 将星系门槛任务改为进入前可完成的采集/扫描类目标，并验证旧档已解锁星球不反锁。
8. 红灯：新增 `tests/design/ui-componentization.test.mjs` 后，`DropPanel.vue` 直接写 `props.state.combat.lastDropItems`。
9. 修复：`DropPanel.vue` 改为 emit `clearDrops`，由 `App.vue` 统一处理状态更新。
10. 红灯：新增灵田离线上限测试后，16 小时种子在 8 小时离线上限下仍被离线收获。
11. 修复：`SaveSystem.calculateOfflineRewards()` 的灵田部分改用截断后的离线窗口计算。
12. 绿灯：`npm run test:design` 通过，46/46 PASS；`npm run build` 通过。

### 验证

- `npm run test:design`：通过，46/46。
- `npm run build`：通过；仅有 Vite 大 chunk 提示，非本轮设计合规阻塞项。
- 本报告只记录 TDD 设计验收；完整新档到终局的长流程试玩仍属于发布前体验验证，不作为本轮“尚未 PASS 项”阻塞。

### 2026-07-07 新手引导自适应位置修复

Verdict：PASS（本轮任务：修复新手引导气泡遮挡操作、缺少自适应位置的问题）

已读取设计文档：

- `游戏制作/设计方案/总览.md`
- `游戏制作/设计方案/体验设计/10-前期引导设计.md`
- `游戏制作/设计方案/体验设计/11-UI设计.md`

设计方案 vs 当前实现：

| 审查项 | 设计依据 | 设计要求 | 当前实现证据 | 结论 | 修复指导 |
|---|---|---|---|---|---|
| 新手引导位置自适应 | `10-前期引导设计.md`、`11-UI设计.md` | 高亮、箭头和按钮状态在移动端和桌面端不遮挡核心操作；PC/平板/手机核心页面可完成主操作 | `src/ui/TutorialPanel.vue`、`src/ui/tutorialPosition.ts`、`tests/design/tutorial-responsive-position.test.mjs`；Playwright 视口矩阵 1440x900、1366x768、768x1024、390x844、430x932 | 符合 | 无 |

TDD 记录：

1. 红灯：新增 `tests/design/tutorial-responsive-position.test.mjs`，复现 390x844 首屏气泡越界并覆盖 `.btn-breakthrough` 操作区。
2. 修复：新增 `src/ui/tutorialPosition.ts`，按目标内可操作控件计算避让区域，气泡宽度受视口约束，优先上/下/左右避让。
3. 修复：`src/ui/TutorialPanel.vue` 改为同步滚动后测量，使用真实气泡尺寸和 `ResizeObserver` 重新定位；箭头跟随目标中心。
4. 绿灯：`node --test tests/design/tutorial-responsive-position.test.mjs` 通过，2/2。

浏览器证据：

- 复现：390x844 首屏修复前气泡 `left=12 right=392`，超出 390px 视口，且覆盖 `.btn-breakthrough`。
- 修复后：390x844 首屏气泡 `left=12 right=378 top=254 bottom=580`，按钮 `top=592 bottom=637`，不重叠。
- 边界复查：1366x768 第 8 步“商店交易”气泡 `top=375 bottom=680`，商店按钮 `top=692 bottom=736`，不重叠。
- 视口矩阵：1440x900、1366x768、768x1024、390x844、430x932；8 个引导步骤无气泡越界、无覆盖可操作控件；控制台警告/错误、页面错误、请求失败均为 0。

验证：

- `node --test tests/design/tutorial-responsive-position.test.mjs`：通过，2/2。
- `npm run verify:design`：通过（设计门禁 + 70/70 设计测试 + 构建）。Vite 大 chunk 提示仍为非阻塞性能项。

### 2026-07-07 0.5 新档成就初始态修复

Verdict：已修复，待手动复测（本轮任务：修复新档自动完成高阶修炼成就，以及成就进度文字疑似乱码/重叠的问题）

已读取设计文档：

- `游戏制作/设计方案/总览.md`
- `游戏制作/设计方案/核心系统/07-任务与成就系统.md`
- `游戏制作/设计方案/体验设计/11-UI设计.md`

设计方案 vs 当前实现：

| 审查项 | 设计依据 | 设计要求 | 当前实现证据 | 结论 | 修复指导 |
|---|---|---|---|---|---|
| 新档高阶修炼成就门槛 | `07-任务与成就系统.md` §8.4 | `初入修途`阶段为筑基/金丹/元婴；新档练气1阶不应完成筑基、金丹、元婴、化神、渡劫等高阶修炼成就 | `src/config/achievement-config.json`、`src/systems/AchievementSystem.ts`、`tests/design/achievement-cultivation-thresholds.test.mjs` | 符合 | 无 |
| 成就进度显示 | `11-UI设计.md` | 文本不得溢出、重叠；核心页面在桌面和移动端可读、可操作 | `src/ui/AchievementPanel.vue`、浏览器复查成就页进度文字与进度条不重叠 | 符合 | 无 |

TDD 记录：

1. 红灯：新增 `tests/design/achievement-cultivation-thresholds.test.mjs`，复现新档 `maxRealm=1` 时 `cult_1` 被算作 3 阶完成，且修炼成就阈值配置为 `[1,1,1]`。
2. 修复：`achievement-config.json` 和 `AchievementSystem.ts` 将修炼类高阶成就阈值改为筑基及以上；内置默认配置同步修正。
3. 修复：`AchievementPanel.vue` 的进度数字改用短格式显示，并显式覆盖全局 `.progress-text` 的绝对定位样式，让进度文本独立换行、右对齐，避免压住进度条。
4. 补充护栏：`achievement-cultivation-thresholds.test.mjs` 锁定成就面板进度文字不得继承全局居中定位。
5. 绿灯：`node --test tests/design/achievement-cultivation-thresholds.test.mjs` 通过，4/4。

浏览器证据：

- 新档成就页：`初入修途` 为 `1/2（铜）`，`金丹大道` 为 `1/3（铜）`，`元婴老祖` 为 `1/4（铜）`，`化神大能` 为 `1/5（铜）`，`渡劫飞升` 为 `1/6（铜）`；均未 completed。
- 前 8 张成就卡片进度文字与进度条不重叠；未发现替换符或常见 mojibake 模式；控制台错误、页面错误、请求失败均为 0。

验证：

- `node --test tests/design/achievement-cultivation-thresholds.test.mjs`：通过，4/4。
- `npm run verify:design`：通过（设计门禁 + 74/74 设计测试 + 构建）。Vite 大 chunk 提示仍为非阻塞性能项。

### 2026-07-07 1.4 新手引导进度百分比显示修复

Verdict：已修复，待手动复测（本轮任务：修复新手引导百分比文字与说明文字重叠的问题，并将百分比放入进度条）

已读取设计文档：

- `游戏制作/设计方案/总览.md`
- `游戏制作/设计方案/体验设计/10-前期引导设计.md`
- `游戏制作/设计方案/体验设计/11-UI设计.md`

设计方案 vs 当前实现：

| 审查项 | 设计依据 | 设计要求 | 当前实现证据 | 结论 | 修复指导 |
|---|---|---|---|---|---|
| 新手引导进度百分比显示 | `10-前期引导设计.md`、`11-UI设计.md` | 引导进度展示清晰；文本不得溢出、重叠；移动端和桌面端核心页面可操作 | `src/ui/TutorialPanel.vue`、`tests/design/tutorial-responsive-position.test.mjs`；Playwright 610x474、390x844 复查 | 符合 | 无 |

TDD 记录：

1. 红灯：扩展 `tests/design/tutorial-responsive-position.test.mjs`，要求进度百分比位于 `.progress-bar` 内，并覆盖全局 `.progress-text` 的定位干扰。
2. 修复：`TutorialPanel.vue` 将百分比移入进度条内部；进度条改为 `position: relative`、高度 18px；百分比在条内居中显示且 `transform: none`。
3. 绿灯：`node --test tests/design/tutorial-responsive-position.test.mjs` 通过，3/3。

浏览器证据：

- 610x474：最后一步进度文字 `87%` 位于进度条内，未与步骤圆点、标题、说明、操作提示、按钮重叠。
- 390x844：同一路径进度文字位于进度条内，未与内容或按钮重叠。
- 两个视口控制台错误、页面错误、请求失败均为 0。

验证：

- `node --test tests/design/tutorial-responsive-position.test.mjs`：通过，3/3。
- `npm run verify:design`：通过（设计门禁 + 75/75 设计测试 + 构建）。Vite 大 chunk 提示仍为非阻塞性能项。

### 2026-07-07 手动试玩记录：前置检查

用户确认前置检查全部通过，已在 `游戏制作/测试计划/手动试玩测试执行清单.md` 勾选：

| 编号 | 测试项 | 状态 |
|---|---|---|
| 0.1 | 页面启动 | 通过 |
| 0.2 | 新档创建 | 通过 |
| 0.3 | 基础布局 | 通过 |
| 0.4 | 存档基础 | 通过 |
| 0.5 | 新档成就初始态 | 通过 |

### 2026-07-07 1.3 星球采集矿脉储量语义修复

Verdict：已修复，待手动复测（本轮任务：修正矿脉储量总量语义、手动采集固定量、矿机绑定脚下矿物，并增强地图 UI）

已读取设计文档：

- `游戏制作/设计方案/总览.md`
- `游戏制作/设计方案/核心系统/02-星球与资源系统.md`
- `游戏制作/设计方案/玩法系统/13-建筑系统设计.md`
- `游戏制作/设计方案/体验设计/11-UI设计.md`

设计方案 vs 当前实现：

| 审查项 | 设计依据 | 设计要求 | 当前实现证据 | 结论 | 修复指导 |
|---|---|---|---|---|---|
| 矿脉储量与手动采集 | `02-星球与资源系统.md` §1.3、§2.1-2.2 | 储量为矿脉总量；手动每次固定获得矿机1分钟产量；30秒冷却下手动持续速度为矿机2倍；冷却不回满矿脉 | `src/systems/MapSystem.ts`、`tests/design/map-resource-interaction-ui.test.mjs` | 符合 | 无 |
| 矿机采集矿物类型 | `02-星球与资源系统.md`、`13-建筑系统设计.md` | 矿机自动采集该矿脉资源，不应固定产铁+铜 | `src/systems/MapSystem.ts`、`src/systems/SaveSystem.ts`、`tests/design/map-resource-interaction-ui.test.mjs`、`tests/design/production-adjacent-logistics.test.mjs` | 符合 | 无 |
| 星球采集 UI | `02-星球与资源系统.md`、`11-UI设计.md` | 显示矿物类型、单矿脉储量、星球矿物总储量；建筑格子要明显且不遮挡操作 | `src/ui/MapPanel.vue`、`src/App.vue`、`tests/design/map-resource-interaction-ui.test.mjs` | 符合 | 无 |

TDD 记录：

1. 红灯：扩展 `tests/design/map-resource-interaction-ui.test.mjs`，复现手动采集一次拿走整条矿脉、矿机无动态产出接口、地图面板缺矿物总储量汇总。
2. 修复：`MapSystem.ts` 将矿脉生成储量提升到 1 倍储量下至少覆盖矿机12小时产量；手动采集按矿机1分钟产量扣减矿脉储量；矿脉冷却只解除操作锁，不回满储量。
3. 修复：矿机生产改为读取脚下矿脉矿物，在线和离线收益均只产出该矿物，并扣减矿脉储量；建筑暂存容量按动态产出计算。
4. 修复：`MapPanel.vue` 新增右侧矿物总储量表，建筑格子增加明显角标；`App.vue` 传入动态建筑产出。
5. 绿灯：`node --test tests/design/map-resource-interaction-ui.test.mjs` 通过，6/6；`node --test tests/design/production-adjacent-logistics.test.mjs` 通过，2/2。

验证：

- `node --test tests/design/map-resource-interaction-ui.test.mjs`：通过，6/6。
- `node --test tests/design/production-adjacent-logistics.test.mjs`：通过，2/2。
- `npm.cmd run verify:design`：通过（设计门禁 + 89/89 设计测试 + 构建）。Vite 大 chunk 提示仍为非阻塞性能项。

### 2026-07-07 2.12 星球切换与传送阵门控记录

Verdict：部分符合，待修复（试玩发现：当前星球页顶部星球 Tab 可直接切换已解锁星球，弱化传送阵和探索意义）

已读取设计文档：

- `游戏制作/设计方案/总览.md`
- `游戏制作/设计方案/核心系统/02-星球与资源系统.md`
- `游戏制作/设计方案/玩法系统/13-建筑系统设计.md`

设计方案 vs 当前实现：

| 审查项 | 设计依据 | 设计要求 | 当前实现证据 | 结论 | 修复指导 |
|---|---|---|---|---|---|
| 星球内传送点 | `02-星球与资源系统.md` §8.1、§8.3 | 每个星球 1-3 个固定传送点，已解锁传送点用于本星球内瞬间移动 | `MapPanel.vue` 接收 `unlockedTeleports` 并上抛 `teleport`；本轮未改实现 | 符合 | 保留星球内快速传送语义 |
| 跨星球旅行 | `02-星球与资源系统.md` §8.3、`13-建筑系统设计.md` 建筑表 | 星球间旅行需要通过传送阵；首次前往新星球需在当前星球建造传送阵解锁目标；后续点击传送阵选择目标星球 | `MapPanel.vue` 顶部 `planet-tab` 对 `unlockedPlanets` 直接 `emit('switchPlanet', pid)`；`App.vue#handleSwitchPlanet` 直接调用 `PlanetSystem.switchPlanet()`；`PlanetSystem.switchPlanet()` 只检查星球解锁和星系门槛，未检查传送阵链 | 部分符合 | 补 `tests/design/planet-teleport-gate.test.mjs`；正式星球切换需受传送阵/传送门控，顶部 Tab 改为状态查看或仅允许当前/已建立通道目标 |

记录：

1. 本条来自手动试玩判断：直接切换星球会削弱探索与传送阵意义。
2. 设计方案已有标注：传送点偏星球内快速移动，跨星球旅行由传送阵负责。
3. 本轮只记录，不做实现修改；后续修复需先补设计测试再改系统与 UI。

### 2026-07-07 2.3 生产建筑持续生产修复

Verdict：已修复，待手动复测（试玩发现：生产建筑没有自动持续生产，低速加工建筑无法支撑生产线）

已读取设计文档：

- `游戏制作/设计方案/总览.md`
- `游戏制作/设计方案/核心系统/03-生产链系统.md`
- `游戏制作/设计方案/玩法系统/13-建筑系统设计.md`
- `游戏制作/设计方案/核心系统/02-星球与资源系统.md`

设计方案 vs 当前实现：

| 审查项 | 设计依据 | 设计要求 | 当前实现证据 | 结论 | 修复指导 |
|---|---|---|---|---|---|
| 加工建筑持续生产 | `03-生产链系统.md` §4.1-4.3、§8.5、`13-建筑系统设计.md` §5 | 建筑按配方自动消耗原料并生产；无原料暂停，有原料自动恢复；产物暂存在建筑内 | `MapSystem.processAutoProduction()`；`Building.productionProgress`；`tests/design/production-adjacent-logistics.test.mjs` | 符合 | 无 |
| 低速产物进度累积 | `03-生产链系统.md` §4.2、§8.7 | 每个生产建筑必须持有生产进度，刷新后不能丢失；低速产物不能每分钟取整清零 | `src/systems/MapSystem.ts` 新增 `productionProgress` 并随 `_buildings` 入档；红测覆盖萃取机 0.5/分钟两分钟产 1 个 | 符合 | 无 |
| 生产结算时间 | `13-建筑系统设计.md` §8.1 | 建筑后台持续运作，暂存满才停止产出 | `MapSystem.update()` 按已结算整数分钟推进，同时保留未满 1 分钟剩余时间 | 符合 | 无 |

TDD 记录：

1. 红灯：扩展 `tests/design/production-adjacent-logistics.test.mjs`，复现萃取机 `0.5/分钟` 连续两次 1 分钟结算仍没有产物。
2. 修复：`Building` 增加 `productionProgress`，`processAutoProduction()` 将不足 1 个的产物进度按 item 累积，达到整数后进入建筑暂存。
3. 修复：`MapSystem.update()` 不再把结算间隔直接重置为当前时间，而是只推进已结算的整数分钟，避免丢失剩余秒数。
4. 兼容：新建建筑和旧存档建筑默认补 `productionProgress = {}`，随 `_buildings` 正常保存。

验证：

- `node --test tests/design/production-adjacent-logistics.test.mjs`：通过，3/3。
- `node --test tests/design/production-adjacent-logistics.test.mjs tests/design/map-resource-interaction-ui.test.mjs tests/design/production-map-entry.test.mjs`：通过，11/11。

### 2026-07-07 1.3 矿脉储量12小时基准修正

Verdict：已修复，待手动复测（本轮任务：单矿脉1倍储量至少满足矿机12小时产量，并兼容旧存档低储量地图）

已读取设计文档：

- `游戏制作/设计方案/总览.md`
- `游戏制作/设计方案/核心系统/02-星球与资源系统.md`
- `游戏制作/设计方案/玩法系统/13-建筑系统设计.md`

设计方案 vs 当前实现：

| 审查项 | 设计依据 | 设计要求 | 当前实现证据 | 结论 | 修复指导 |
|---|---|---|---|---|---|
| 单矿脉储量基准 | `02-星球与资源系统.md` §1.3、§2.1-2.2 | 1倍储量下单矿脉至少覆盖对应矿机12小时产量，铁矿129600~259200，其他矿64800~129600 | `src/systems/MapSystem.ts`、`tests/design/map-resource-interaction-ui.test.mjs` | 符合 | 无 |
| 旧存档低储量迁移 | `02-星球与资源系统.md` 存档兼容要求 | 已生成地图不应要求重开档；低于新基准的矿脉按剩余比例放大 | `MapSystem.afterLoad()`、`migrateMineReserveScale()`、`map-resource-interaction-ui.test.mjs` | 符合 | 无 |

TDD 记录：

1. 红灯：新增断言，生成矿脉必须满足矿机12小时储量；旧存档 240/240 铜矿加载后应迁移为 64800/64800。
2. 修复：`PLANET_MINE_RESOURCES` 提升为铁矿129600~259200、其他矿64800~129600；`afterLoad()` 按当前剩余比例迁移旧低储量矿脉。
3. 绿灯：`node --test tests/design/map-resource-interaction-ui.test.mjs` 通过，6/6。
4. 门禁：`npm.cmd run verify:design` 通过，89/89 设计测试和生产构建均通过。

### 2026-07-07 1.3 星图 Canvas 点击坐标修复

Verdict：已修复，待手动复测（本轮任务：修正 Canvas 响应式缩放后点击位置、黄色选中框和格子坐标不同步）

已读取设计文档：

- `游戏制作/设计方案/总览.md`
- `游戏制作/设计方案/核心系统/02-星球与资源系统.md`
- `游戏制作/设计方案/玩法系统/13-建筑系统设计.md`
- `游戏制作/设计方案/体验设计/11-UI设计.md`

设计方案 vs 当前实现：

| 审查项 | 设计依据 | 设计要求 | 当前实现证据 | 结论 | 修复指导 |
|---|---|---|---|---|---|
| 地图点击坐标 | `11-UI设计.md` §7.2、`02-星球与资源系统.md` §8.7.6 | 点击格子应选择对应格子并显示详细信息；桌面和移动端核心地图操作可用 | `src/ui/MapPanel.vue` 使用 `getCanvasCellFromEvent()` 按 `canvas.width / rect.width` 与 `canvas.height / rect.height` 换算；`tests/design/map-drag-build-ui.test.mjs` | 符合 | 无 |
| 建造悬停与右键 | `13-建筑系统设计.md` §2.2 | 拖拽/快捷建造命中位置必须与可建造格子高亮一致 | `handleMouseMove()`、`handleCanvasDragOver()`、`handleRightClick()` 统一使用缩放换算 helper | 符合 | 无 |

TDD 记录：

1. 红灯：扩展 `tests/design/map-drag-build-ui.test.mjs`，要求 Canvas 点击、悬停、拖放和右键统一使用响应式缩放坐标换算。
2. 修复：`MapPanel.vue` 新增 `getCanvasCellFromEvent()`，用 Canvas 内部分辨率与实际显示尺寸比例换算格子坐标。
3. 绿灯：`node --test tests/design/map-drag-build-ui.test.mjs` 通过，2/2。

浏览器证据：

- Chrome headless 1032x567，`http://127.0.0.1:3002/`：点击视觉格 `(0,0)` 后面板显示 `(0, 0)`；点击视觉格 `(1,1)` 后面板显示 `(1, 1)`；控制台错误/警告为 0。

验证：

- `node --test tests/design/map-drag-build-ui.test.mjs`：通过，2/2。
- `node --test tests/design/map-resource-interaction-ui.test.mjs`：通过，6/6。
- `node --test tests/design/production-adjacent-logistics.test.mjs`：通过，2/2。
- `npm.cmd run verify:design`：通过（设计门禁 + 89/89 设计测试 + 构建）。Vite 大 chunk 提示仍为非阻塞性能项。

### 2026-07-08 1.5 装备界面对齐与浮窗收纳优化

Verdict：已修复，待手动复测（本轮任务：装备列表不再横向塞入对比/穿戴/出售/分解按钮，点击装备后由详情区和浮窗承载操作）

已读取设计文档：

- `游戏制作/设计方案/总览.md`
- `游戏制作/设计方案/核心系统/04-装备系统.md`
- `游戏制作/设计方案/体验设计/11-UI设计.md`

设计方案 vs 当前实现：

| 审查项 | 设计依据 | 设计要求 | 当前实现证据 | 结论 | 修复指导 |
|---|---|---|---|---|---|
| 背包装备列表可扫描性 | `11-UI设计.md` §0.2、§11.6；`04-装备系统.md` §10.4 | UI 信息层次清晰，文本不溢出；背包列表承担筛选、排序、浏览和选择 | `EquipmentPanel.vue` 的 `.equip-item` 移除行内 `.equip-actions`，改为信息行；`equipment-backpack-usability.test.mjs` | 符合 | 无 |
| 选中装备操作入口 | `04-装备系统.md` §10.3、§10.5、§11.6 | 装备详情展示品质、词条、强化等级、战力和属性；穿戴、对比、强化、出售、分解必须通过系统接口 | `selected-equipment-detail`、`selected-equipment-action-grid`；事件仍上抛 `equip/unequip/sell/dismantle/enhance` | 符合 | 无 |
| 对比与养成浮窗 | `04-装备系统.md` §10.3、§10.5；`11-UI设计.md` §5.4、§11.6 | 对比展示当前同部位装备与新装备差异；强化 UI 展示消耗、成功率和失败风险；弹窗/按钮在移动端可用 | `equipment-modal-backdrop`、`comparison-panel`、`equipment-growth-modal`；移动端 2 列操作网格和可滚动浮窗 | 符合 | 无 |
| UI 状态边界 | `11-UI设计.md` §11.5 | UI 只维护派生交互状态，不直接写深层业务状态 | `ui-componentization.test.mjs` 通过；`EquipmentPanel.vue` 只读 `props.state` 并上抛事件 | 符合 | 无 |

TDD 记录：

1. 红灯：更新 `tests/design/equipment-backpack-usability.test.mjs`，要求背包行不再渲染拥挤的行内操作，点击装备只选中详情，对比/养成/出售/分解进入浮窗或详情操作区。
2. 修复：`EquipmentPanel.vue` 新增 `activeEquipmentOverlay`，`selectEquipment()` 只设置选中装备；列表行改为信息行，详情区新增 4 列操作网格，移动端 2 列。
3. 修复：对比、装备养成、出售确认、分解确认统一进入 `equipment-modal-backdrop`；强化和无限品质升级仍走 `EnhanceSystem`/`EquipmentSystem` 事件链，不恢复锻造台。
4. 绿灯：`node --test tests/design/equipment-backpack-usability.test.mjs` 通过，7/7。

验证：

- `node --test tests/design/equipment-backpack-usability.test.mjs`：通过，7/7。
- `npm.cmd run verify:design`：通过（设计门禁 + 107/107 设计测试 + 构建）。Vite 大 chunk 提示仍为非阻塞性能项。
- Playwright 视觉烟测：`http://127.0.0.1:3000/` 桌面 1440×900、移动 390×844 装备页均无横向溢出、无 `.equip-actions` 行内操作容器、控制台错误 0；当前新档无装备行，详情/浮窗结构由设计测试覆盖。截图：`.agent/reports/equipment-ui-desktop.png`、`.agent/reports/equipment-ui-mobile.png`。

备注：

- 手动清单 `1.5` 继续保持 `🔁`，等待试玩复测确认。
### 2026-07-09 1.3 灵田种植、种子来源、维修站与星图 UI 优化

Verdict：已修复，等待手动复测（本轮新增灵田作为可种植土地、野生资源两次采集、作物种植与营养度、种子来源、基础肥料、维修站自动修复、资源扫描位置和灵田详情 UI）。

已读取设计文档：

- `游戏制作/设计方案/总览.md`
- `游戏制作/设计方案/核心系统/02-星球与资源系统.md`
- `游戏制作/设计方案/玩法系统/13-建筑系统设计.md`
- `游戏制作/设计方案/体验设计/11-UI设计.md`

设计方案 vs 当前实现：

| 审查项 | 设计依据 | 设计要求 | 当前实现证据 | 结论 | 修复指导 |
|---|---|---|---|---|---|
| 灵田土地与野生采集 | `02-星球与资源系统.md`、本轮试玩决策 | 灵田是土地类型；原始灵田提供野生资源手动采集，默认2次；野生资源采集概率掉种子并写入掉落日志 | `MapSystem.collectWildFarmResource()`、`MapTile.wildResourceId/wildHarvestsRemaining`、`tests/design/map-farm-template-production.test.mjs` | 符合 | 等用户复测 |
| 作物种植与营养度 | `02-星球与资源系统.md`、`13-建筑系统设计.md` | 建造灵田设施后选择作物并消耗种子；未选作物不生产；营养度降低产量，肥料恢复营养度 | `src/config/farm-crops.json`、`MapSystem.setFarmCrop()`、`MapSystem.applyFertilizer()`、`recipe-config.json` 的 `basic_fertilizer` | 符合 | 等用户复测 |
| 种子来源闭环 | 本轮试玩决策、`15-商店与交易系统.md` | 基础种子可从商店购买，手动采集和怪物掉落也能获得，避免早期卡死 | `shop-config.json` 种子包；`monster-templates.json` 8% 种子掉落；`farm-crops.json` 手采掉落配置；`names.ts` 名称映射 | 符合 | 等用户复测 |
| 维修站自动修复 | `13-建筑系统设计.md` §建筑生命与修复、本轮试玩决策 | 建筑受损后有自动修复路径；维修站按范围修复、消耗材料，材料不足暂停，已摧毁建筑不能恢复 | `MapSystem.processAutoRepair()`、`repair_station` 建筑配置、`tests/design/map-building-repair.test.mjs` | 符合 | 等用户复测 |
| 星图 UI 信息层级 | `11-UI设计.md`、`02-星球与资源系统.md` | 资源扫描位于星图矩阵下方；格子图例融合进星图；灵田详情显示野生资源/作物/种子/营养度/肥料/理论产量 | `MapPanel.vue` 的 `map-resource-scan`、`farmSummaryRows`、灵田详情作物和肥料操作；`tests/design/map-resource-interaction-ui.test.mjs` | 符合 | 等用户复测 |

TDD 记录：
1. 红灯：新增/扩展 `map-farm-template-production.test.mjs`、`map-building-repair.test.mjs`、`map-resource-interaction-ui.test.mjs`，覆盖野生采集、种子来源、作物选择、营养度、肥料、维修站和 UI 位置。
2. 修复：`MapSystem.ts` 增加灵田野生资源、作物种植、营养度产出、肥料、维修站和自动修复；`MapPanel.vue` 增加作物选择/施肥/灵田扫描；`App.vue` 接入作物配置和事件。
3. 配置：新增 `farm-crops.json`，补 `basic_fertilizer` 配方，补灵液根种/木晶藤种子/基础肥料名称，补商店和怪物种子来源。
4. 手动清单：`1.3` 从 `✅` 回到 `🔁`，等待本轮新增内容复测确认。

验证：
- `node --test tests/design/map-farm-template-production.test.mjs tests/design/map-resource-interaction-ui.test.mjs tests/design/map-building-repair.test.mjs`：通过，15/15。
- `npm.cmd run build`：通过；Vite 大 chunk warning 非阻塞。
- `npm.cmd run verify:design`：通过；设计门禁通过，122/122 设计测试通过，生产构建通过。
