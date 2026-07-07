# Phase 2: 内容扩展

## 概述

Phase 2 的目标是在 MVP 核心循环基础上扩展完整游戏内容：解锁本阶段10个正式星球（仙界/额外星球边界见 Phase 5.1 决策）、实现完整生产链系统、装备强化+词条系统、各星球Boss战斗、主线任务前5章（第零章~第四章，覆盖练气→金丹期），以及科技树系统。完成本阶段后玩家可体验从练气到金丹的完整修仙旅程。

## 任务清单

> 状态标记口径：`✅` 仅表示当前任务可判定为设计符合；`⚠️` 表示部分符合、需修正或需验证；`❌` 表示不符合或未实现。

### 2.1 全部星球解锁

| 序号 | 任务 | 涉及文件 | 依赖 | 工时 |
|------|------|---------|------|------|
| 2.1.1 | ✅ 扩展 planet-config.json，新增灵植星（木晶/灵液/孢子）、幽冥星（魂石/暗苔/幽冥火）、天晶星（天晶/雷髓/电弧石）资源配置 | src/config/planet-config.json | Phase 1 | 2h |
| 2.1.2 | ✅ 扩展 planet-config.json，新增混沌星（混沌石/虚空藤/道韵碎片）、火山星（火晶石/熔岩精华/地心火）、冰封星（玄冰石/冰魄/寒霜精华）资源配置 | src/config/planet-config.json | 无 | 2h |
| 2.1.3 | ✅ 扩展 planet-config.json，新增浮空星（风灵石/云晶/天空之水）、深渊星（深渊石/混沌本源/虚空精华）资源配置 | src/config/planet-config.json | 无 | 1h |
| 2.1.4 | ✅ 实现星球解锁条件校验：境界匹配检查（起源星/玄铁星/灵植星=初始，幽冥星/火山星=金丹期，天晶星/冰封星=元婴期，混沌星/浮空星/深渊星=化神期），未满足条件时显示解锁提示 | src/systems/PlanetSystem.ts | 2.1.1~2.1.3 | 2h |
| 2.1.5 | ✅ 实现星球采集倍率：各星球独立倍率（起源星x1.0、火山星x1.5、冰封星x1.8、浮空星x2.5、深渊星x3.0），影响该星球所有资源采集速率 | src/systems/ResourceSystem.ts | 2.1.4 | 1h |
| 2.1.6 | ✅ 实现跨星球资源物流 UI：显示各星球资源存量、运输队列、星舟容量和运输时间 | src/ui/PlanetPanel.vue | 2.1.4 | 3h |
| 2.1.7 | ✅ 实现星舟升级系统：5级星舟（容量20→50→100→200→500，速度x1.0→x1.2→x1.5→x2.0→x3.0），消耗材料和星币升级，速度影响跨星球运输时间 | src/systems/TransportSystem.ts | 2.1.6 | 2h |

### 2.2 天气系统

| 序号 | 任务 | 涉及文件 | 依赖 | 工时 |
|------|------|---------|------|------|
| 2.2.1 | ✅ 实现 WeatherSystem：60分钟周期轮转+概率触发机制，8种天气类型（晴朗/小雨/雷暴/空间裂缝/火山喷发/暴风雪/云海/虚空裂缝）；灵植星特殊天气40%（小雨20%/雷暴20%）已通过 `tests/design/weather-resource-rules.test.mjs` 验证 | src/systems/WeatherSystem.ts | 2.1.1~2.1.3 | 3h |
| 2.2.2 | ✅ 实现天气对采集的影响：特殊天气解锁专属资源采集（生命露水需雨天、雷髓需雷暴、道韵碎片需空间裂缝等），非对应天气产出为0 | src/systems/WeatherSystem.ts, src/systems/ResourceSystem.ts | 2.2.1 | 2h |
| 2.2.3 | ✅ 实现天气预测器：灵石阁5灵石购买，显示未来1小时天气序列 | src/ui/WeatherPanel.vue | 2.2.1 | 2h |
| 2.2.4 | ✅ 实现天气 UI：当前星球天气状态图标、倒计时、特殊天气高亮提示 | src/ui/WeatherPanel.vue | 2.2.1 | 1h |

### 2.3 生产链系统

| 序号 | 任务 | 涉及文件 | 依赖 | 工时 |
|------|------|---------|------|------|
| 2.3.1 | ✅ 编写生产配方配置表 recipe-config.json，包含三条主线（装备材料线/修炼丹药线/强化材料线）全部配方：产物、原料、设备、基础时间、产出数量 | src/config/recipe-config.json | 无 | 3h |
| 2.3.2 | ✅ 实现 ProductionSystem 核心：生产线管理，支持 startProduction(recipeId)、getProductionProgress()、collectProduct()；正式生产已绑定地图建筑，旧独立队列仅作兼容迁移，已通过 `tests/design/production-map-entry.test.mjs` 和 `tests/design/production-adjacent-logistics.test.mjs` 验证 | src/systems/ProductionSystem.ts | 1.1.2, 2.3.1 | 3h |
| 2.3.3 | ✅ 实现生产设备：熔炼炉（初始）、蒸馏器（筑基期）、萃取机（筑基期）、炼丹炉（金丹期）、精炼台（金丹期）、锻造台（初始），每种设备独立生产线 | src/systems/ProductionSystem.ts | 2.3.2 | 3h |
| 2.3.4 | ✅ 实现生产速度公式。**历史公式记录**：旧设备等级公式不得作为正式验收口径；正式公式以地图建筑等级、相邻加成、科技加成和传送阵加成为准 | src/systems/ProductionSystem.ts | 2.3.2 | 2h |
| 2.3.5 | ✅ 实现设备升级系统：每种设备5级，消耗材料升级，升级提升产量/速度/成功率（熔炼炉+20%/级、炼丹炉+10%成功率/级） | src/systems/ProductionSystem.ts | 2.3.3 | 2h |
| 2.3.6 | ✅ 实现生产 UI：生产面板作为地图建筑生产入口/总览，不能绕过地图建筑独立生产；已通过 `tests/design/production-map-entry.test.mjs` 验证 | src/ui/ProductionPanel.vue | 2.3.2 | 3h |
| 2.3.7 | ✅ 实现灵田种田系统：灵植星开辟灵田（最多12块），种植灵草种子，定时收获，并支持10级升级系统（产量x1.0→x3.5）和种子阶梯解锁（百年/千年/稀有/史诗/传说）；已通过 `tests/design/farm-seed-tier.test.mjs` 验证 | src/systems/FarmSystem.ts | 2.1.1 | 3h |
| 2.3.8 | ✅ 实现灵田 UI：灵田格子布局、种植/收获操作、生长进度、灵田升级入口 | src/ui/FarmPanel.vue | 2.3.7 | 2h |

### 2.4 装备强化+词条系统

| 序号 | 任务 | 涉及文件 | 依赖 | 工时 |
|------|------|---------|------|------|
| 2.4.1 | ✅ 扩展 EnhanceSystem 支持二周目+30上限（仅实现上限扩展逻辑，二周目本身在 Phase 4） | src/systems/EnhanceSystem.ts | Phase 1.6 | 1h |
| 2.4.2 | ✅ 实现词条系统 AffixSystem：词条槽由品质决定（白1/绿2/蓝3/紫4/橙红金5），强化不增加槽位；已通过 `tests/design/equipment-affix-quality.test.mjs` 验证 | src/systems/AffixSystem.ts | 2.4.1 | 3h |
| 2.4.3 | ✅ 实现词条池抽取：按权重随机抽取词条类型（攻击+1~5%/暴击率+0.5~2%/穿透+0.5~2%等13种），互斥组规则（攻击向最多2/防御向最多2/功能向最多1） | src/systems/AffixSystem.ts | 2.4.2 | 3h |
| 2.4.4 | ✅ 实现特殊词条（槽5）：8种特殊词条（狂战士之怒/铁壁守护/生命汲取等）。**历史实现记录**：旧负面词条只可迁移为只读兼容记录，正式词条为正面词条 | src/systems/AffixSystem.ts | 2.4.2 | 2h |
| 2.4.5 | ✅ 实现词条重铸：消耗重铸石+星币，重新随机指定词条槽，可锁定1-2个词条（锁定费用翻倍） | src/systems/AffixSystem.ts | 2.4.2 | 2h |
| 2.4.6 | ✅ 实现品质对词条数值的影响：品质越高词条数值区间偏移越大（白60~80%/橙100~120%/红110~130%） | src/systems/AffixSystem.ts | 2.4.2 | 1h |
| 2.4.7 | ✅ 实现全局属性软硬上限约束：暴击率软30%硬80%、穿透软30%硬75%、闪避率软25%硬50%等，超出软上限部分效果减半 | src/systems/CombatSystem.ts | 2.4.2 | 2h |
| 2.4.8 | ✅ 实现词条 UI：装备详情中按品质显示词条槽、重铸界面（选择槽位/锁定/消耗预览）、legacy 词条只读展示。正式验收不得固定为5槽或依赖负面词条颜色 | src/ui/EquipmentPanel.vue | 2.4.2 | 3h |

### 2.5 Boss 战斗系统

| 序号 | 任务 | 涉及文件 | 依赖 | 工时 |
|------|------|---------|------|------|
| 2.5.1 | ✅ 扩展 monster-templates.json，新增全部Boss配置：万藤妖树（灵植星/筑基10阶）、冥王守卫（幽冥星/金丹10阶）、雷狱天君（天晶星/元婴10阶）、混沌主宰（混沌星/化神10阶），并包含各Boss独立暴击率和暴击伤害字段；已通过 `tests/design/boss-config-completeness.test.mjs` 验证 | src/config/monster-templates.json | Phase 1 | 3h |
| 2.5.2 | ✅ 实现Boss技能系统：每个Boss 3-5个技能（含冷却、效果、应对策略），技能按优先级和冷却自动释放；矿脉巨兽「地裂冲击」已按设计配置为击退效果，已通过 `tests/design/boss-config-completeness.test.mjs` 验证 | src/systems/BossSystem.ts | 1.7.6 | 3h |
| 2.5.3 | ✅ 实现状态效果系统 StatusEffectSystem：灼烧（DoT 2%/s）、流血（DoT 50%攻击/s）、减速（-50%）、冰冻/麻痹/眩晕（控制）、破防（-50%防御），Boss对同种控制5秒免疫 | src/systems/StatusEffectSystem.ts | 1.7.1 | 3h |
| 2.5.4 | ✅ 实现Boss掉落表：每个Boss独立掉落表（星币、材料、灵石、装备图纸、功法残页），按概率判定 | src/systems/BossSystem.ts | 2.5.1 | 2h |
| 2.5.5 | ✅ 实现Boss刷新机制：Boss被击败后进入冷却（3~15分钟），冷却结束后可再次挑战 | src/systems/BossSystem.ts | 2.5.2 | 1h |
| 2.5.6 | ✅ 实现Boss挑战券：灵石阁购买（金丹期2灵石/元婴期3灵石/化神期5灵石），使用后立即刷新当前星球Boss，每日限购3张 | src/systems/BossSystem.ts, src/systems/ShopSystem.ts | 2.5.5 | 1h |
| 2.5.7 | ✅ 实现副本系统：5个日常副本（星尘矿洞3次/天、灵药园3次/天、冥界试炼2次/天、雷域秘境2次/天、混沌幻境1次/天），通关奖励灵石和材料，副本入口显示推荐战力 vs 当前战力对比；已通过 `tests/design/combat-power-ui.test.mjs` 验证 | src/systems/DungeonSystem.ts | 2.5.2 | 3h |
| 2.5.8 | ✅ 实现Boss战 UI：Boss血条（含技能图标）、技能提示（Boss蓄力红条）、掉落预览、战斗策略提示、推荐战力 vs 当前战力对比；已通过 `tests/design/combat-power-ui.test.mjs` 验证 | src/ui/CombatPanel.vue | 2.5.2 | 2h |

### 2.6 主线任务系统（第零章~第四章）

| 序号 | 任务 | 涉及文件 | 依赖 | 工时 |
|------|------|---------|------|------|
| 2.6.1 | ✅ 编写任务配置表 quest-config.json，第零章7个任务（醒来→离开起源星）、第一章11个任务（醒来→星舟启航）、第二章9个任务（深层矿脉→筑基准备） | src/config/quest-config.json | 无 | 3h |
| 2.6.2 | ✅ 编写任务配置续：第三章12个任务（新世界→冰封之旅）、第四章9个任务（阴暗之地→金丹大道） | src/config/quest-config.json | 无 | 2h |
| 2.6.3 | ✅ 实现 QuestSystem：任务状态机（locked→active→completed→claimed），支持 accept/complete/claim 操作，任务目标类型：采集/打造/击杀/探索/建造 | src/systems/QuestSystem.ts | 1.1.2 | 3h |
| 2.6.4 | ✅ 实现任务进度追踪：监听各系统事件（resource:gathered、equip:crafted、monster:killed 等），自动更新任务进度 | src/systems/QuestSystem.ts | 2.6.3, 1.1.3 | 2h |
| 2.6.5 | ✅ 实现章节奖励发放：每章完成后解锁对应功能（第零章→科技树、第一章→自动采集、第三章→蒸馏器/萃取机、第四章→精炼台/炼丹炉） | src/systems/QuestSystem.ts | 2.6.3 | 2h |
| 2.6.6 | ✅ 实现任务跳过机制边界：正式任务无官方跳过，开发/debug 跳过必须带标记且不能作为 PASS 证据；已通过 `tests/design/quest-achievement-ui-guardrails.test.mjs` 验证无正式 skip API/按钮且 `skipped` 状态显示为调试跳过 | src/systems/QuestSystem.ts | 2.6.3 | 1h |
| 2.6.7 | ✅ 实现任务 UI：当前任务追踪面板（章节名/任务目标/进度/奖励/前往按钮）、任务日志、章节完成动画 | src/ui/QuestPanel.vue | 2.6.3 | 3h |

### 2.7 科技树系统

| 序号 | 任务 | 涉及文件 | 依赖 | 工时 |
|------|------|---------|------|------|
| 2.7.1 | ✅ 编写科技树配置表 tech-tree.json；当前已按设计方案补齐7分支（采集/生产/探索/战斗/建筑/经济/联动）75个固定节点 + 6个无限节点，旧“三条分支18节点”仅保留为历史阶段记录 | src/config/tech-tree.json | 无 | 2h |
| 2.7.2 | ✅ 实现 TechTreeSystem：正式研究采用研究台 + 灵晶生产链 + 灵晶消耗研究，旧研究点模型仅作旧档兼容字段；已通过 `tests/design/tech-tree-design.test.mjs` 和 `tests/design/research-bench-queue.test.mjs` 验证 | src/systems/TechTreeSystem.ts | 1.1.2 | 3h |
| 2.7.3 | ✅ 实现科技效果应用：采集速度+20%/自动采集+30%/生产速度+20%/品质+30%/材料消耗-20%等，通过 modifier 系统注入到各系统计算中 | src/systems/TechTreeSystem.ts | 2.7.2, 1.4.2, 2.3.4 | 3h |
| 2.7.4 | ✅ 实现科技树 UI：树状图可视化，节点颜色标识（已解锁/可解锁/锁定），点击节点显示详情和研发按钮 | src/ui/TechTreePanel.vue | 2.7.2 | 3h |
| 2.7.5 | ✅ 实现研究台建造和升级：起源星建造研究台，消耗资源升级（精铁/木晶→天晶/魂石→混沌石/道韵） | src/systems/TechTreeSystem.ts | 2.7.2 | 1h |

### 2.8 灵石阁商店

| 序号 | 任务 | 涉及文件 | 依赖 | 工时 |
|------|------|---------|------|------|
| 2.8.1 | ✅ 实现灵石阁商店：稀有材料区（生命露水/幽冥火/电弧石/道韵碎片/虚空藤）、生产蓝图区（5种自动采集蓝图/批量生产蓝图/传送门蓝图） | src/systems/ShopSystem.ts | 1.8.1 | 2h |
| 2.8.2 | ✅ 实现灵石阁设备升级区：通用设备升级券（5灵石）、锻造台升级券（8灵石）、炼丹炉升级券（8灵石）、空间折叠器蓝图（30灵石） | src/systems/ShopSystem.ts | 2.8.1 | 1h |
| 2.8.3 | ✅ 实现灵石阁功法区：御剑术（15灵石/350%）、金刚护体（25灵石/无敌2s）、天罡护体（20灵石/减伤20%）、雷霆万钧（30灵石/500%）、混元功（40灵石/全属性+15%）等 | src/systems/SkillSystem.ts, src/systems/ShopSystem.ts | 2.8.1 | 2h |
| 2.8.4 | ✅ 实现灵石获取补充渠道：日常副本通关（2~5灵石/次）、每日任务3灵石、星币兑换（10万星币=1灵石，每日5次）、Boss首杀（5~10灵石） | src/systems/CombatSystem.ts, src/systems/DungeonSystem.ts | 2.5.7 | 1h |
| 2.8.5 | ✅ 实现灵石阁 UI：分页标签（材料/蓝图/设备/功法），灵石余额显示，购买确认弹窗 | src/ui/ShopPanel.vue | 2.8.1 | 2h |

### 2.9 技能系统（基础版）

| 序号 | 任务 | 涉及文件 | 依赖 | 工时 |
|------|------|---------|------|------|
| 2.9.1 | ✅ 实现技能槽管理：练气1/0→筑基2/1→金丹3/1→元婴4/2→化神4/2→渡劫5/3（主动/被动），境界提升自动解锁槽位 | src/systems/SkillSystem.ts | 1.3.3 | 2h |
| 2.9.2 | ✅ 实现主动技能释放：选择技能→计算伤害（attack x multiplier x (1-reduction) x crit）→应用特效（灼烧/减速/麻痹等）→进入冷却 | src/systems/SkillSystem.ts | 1.7.1, 2.5.3 | 3h |
| 2.9.3 | ✅ 实现被动技能效果：聚灵术（星元+10%）、铁壁功（防御+15%）、天罡护体（减伤+20%）、混元功（全属性+15%），通过 modifier 叠加 | src/systems/SkillSystem.ts | 2.9.1 | 2h |
| 2.9.4 | ✅ 实现技能冷却公式：finalCD = baseCD x (1 - totalCDR)，冷却缩减上限50%，来源：装备词条/套装/被动功法 | src/systems/SkillSystem.ts | 2.9.2 | 1h |
| 2.9.5 | ✅ 实现技能 UI：技能栏（主动技能图标+冷却转圈）、被动技能列表、技能详情（倍率/冷却/特效）、技能槽位管理 | src/ui/SkillPanel.vue | 2.9.2 | 3h |

## 本阶段产出

完成 Phase 2 后，游戏具备以下可玩内容：

1. **本阶段10个正式星球**：起源星→深渊星完整探索，各星球独特资源和采集倍率；Phase 5 仙界/额外星球是否当前开放另见5.1标记
2. **天气系统**：7种特殊天气，影响专属资源采集
3. **完整生产链**：三条主线（装备材料/修炼丹药/强化材料），7种生产设备，灵田种田
4. **词条系统**：5词条槽、13种主词条、8种特殊词条、重铸机制、全局属性约束
5. **Boss 战斗**：5大Boss（矿脉巨兽→混沌主宰），技能系统、状态效果、掉落表
6. **副本系统**：5个日常副本，每日限定挑战
7. **主线任务**：第零章~第四章（48个任务：7+11+9+12+9），引导从练气到金丹
8. **科技树**：已补齐7分支75个固定节点+6个无限节点，研究台+灵晶生产链作为正式研究口径
9. **灵石阁**：稀有材料/蓝图/设备/功法完整商店
10. **技能系统**：练气→金丹期技能搭配，主动+被动+冷却系统

**预估代码量**：约4000行（不含配置JSON和样式）
**预估开发周期**：5-6周（单人）
