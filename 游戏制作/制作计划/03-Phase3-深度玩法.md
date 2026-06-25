# Phase 3: 深度玩法

## 概述

Phase 3 的目标是为游戏增加深度玩法和长期目标：入侵防御系统提供基地建设玩法、成就系统提供115个长期追求目标、技能系统扩展到渡劫期完整版、装备套装系统提供6套套装效果、主线任务后5章（第五章~第十章，覆盖金丹→渡劫期）、每日任务系统提供日常循环。完成本阶段后玩家可体验从金丹到渡劫飞升的完整修仙旅程，一周目内容全部完成。

## 任务清单

### 3.1 入侵防御系统

| 序号 | 任务 | 涉及文件 | 依赖 | 工时 |
|------|------|---------|------|------|
| 3.1.1 | ✅ 编写入侵波次配置表 invasion-waves.json，8个星球入侵怪物表 | src/config/invasion-waves.json | Phase 2.1 | 3h |
| 3.1.2 | ✅ 编写防御设施配置表 defense-facilities.json，7种设施 | src/config/defense-facilities.json | 无 | 3h |
| 3.1.3 | ✅ 实现 InvasionSystem 核心：入侵定时器、入侵类型随机抽取 | src/systems/InvasionSystem.ts | 1.1.2 | 3h |
| 3.1.4 | ✅ 实现入侵怪物路径AI（简化版，无路径寻路） | src/systems/InvasionSystem.ts | 3.1.3 | 3h |
| 3.1.5 | ✅ 实现防御设施放置系统：7种设施数量上限 | src/systems/DefenseSystem.ts | 3.1.2 | 3h |
| 3.1.6 | ✅ 实现设施升级系统：5级升级 | src/systems/DefenseSystem.ts | 3.1.5 | 2h |
| 3.1.7 | ✅ 实现入侵战斗结算（简化版战力对比） | src/systems/InvasionSystem.ts | 3.1.4, 3.1.5 | 3h |
| 3.1.8 | ✅ 实现入侵奖惩：成功/失败倍率 | src/systems/InvasionSystem.ts | 3.1.7 | 2h |
| 3.1.9 | ✅ 实现巢穴摧毁机制：每星球3巢穴，摧毁停止入侵24~72h | src/systems/InvasionSystem.ts | 3.1.3 | 3h |
| 3.1.10 | ✅ 实现离线入侵保护：离线最多4次，效率80% | src/systems/InvasionSystem.ts | 3.1.3, 1.9.5 | 2h |
| 3.1.11 | ✅ 实现入侵防御 UI：状态/波次/奖励 | src/ui/InvasionPanel.vue | 3.1.3 | 4h |

### 3.2 成就系统

| 序号 | 任务 | 涉及文件 | 依赖 | 工时 |
|------|------|---------|------|------|
| 3.2.1 | ✅ 编写成就配置表 achievement-config.json，7大类70个成就（3阶=210个目标）：修炼15/战斗杀怪5/Boss6/战斗技巧7/生产10/探索6/收集7/强化7/挑战7 | src/config/achievement-config.json | 无 | 4h |
| 3.2.2 | ⏳ 编写称号配置表 title-config.json，20个称号（10标准+10无尽）。**部分完成**：已有20个称号，但解锁条件和奖励与设计方案不符（设计要求"完成星球全部成就"解锁+星球采集+30%，实际用单项成就+属性百分比） | src/config/title-config.json | 无 | 1h |
| 3.2.3 | ✅ 实现 AchievementSystem：成就状态管理、自动更新进度 | src/systems/AchievementSystem.ts | 1.1.3 | 3h |
| 3.2.4 | ✅ 实现成就奖励发放：属性加成 | src/systems/AchievementSystem.ts | 3.2.3 | 2h |
| 3.2.5 | ✅ 实现称号系统：解锁条件判定、称号装备 | src/systems/AchievementSystem.ts | 3.2.3, 3.2.2 | 2h |
| 3.2.6 | ✅ 实现成就计数规则引擎 | src/systems/AchievementSystem.ts | 3.2.3 | 2h |
| 3.2.7 | ✅ 实现成就 UI：分类标签页、进度条、称号展示 | src/ui/AchievementPanel.vue | 3.2.3 | 3h |
| 3.2.8 | ✅ 实现成就完成通知（未实现动画/音效） | src/ui/AchievementPanel.vue | 3.2.3 | 1h |

### 3.3 技能系统完整版

| 序号 | 任务 | 涉及文件 | 依赖 | 工时 |
|------|------|---------|------|------|
| 3.3.1 | ⏳ 扩展 skill-templates.json，新增元婴期技能。**未完成**：当前配置仅10个主动技能，缺失5个（混沌掌/诛仙剑阵/天地归虚/万法归宗/净化之光） | src/config/skill-templates.json | Phase 2.9 | 1h |
| 3.3.2 | ⏳ 扩展 skill-templates.json，新增化神期技能。**未完成**：同上 | src/config/skill-templates.json | 无 | 1h |
| 3.3.3 | ⏳ 扩展 skill-templates.json，新增渡劫期技能。**未完成**：同上 | src/config/skill-templates.json | 无 | 1h |
| 3.3.4 | ⏳ 扩展 skill-templates.json，新增渡劫期被动技能。**未完成**：设计要求15主动+8被动，当前仅10主动 | src/config/skill-templates.json | 无 | 1h |
| 3.3.5 | ✅ 实现技能槽扩展：元婴4主动2被动、化神4主动2被动、渡劫5主动3被动（设计方案06-技能系统.md §1） | src/systems/SkillSystem.ts | 2.9.1 | 1h |
| 3.3.6 | ✅ 实现打断机制：Boss蓄力→虚弱 | src/systems/SkillSystem.ts, src/systems/BossSystem.ts | 3.3.1 | 2h |
| 3.3.7 | ✅ 实现雷属性标签系统 | src/systems/SkillSystem.ts | 3.3.1 | 1h |
| 3.3.8 | ⏳ 实现万法归宗技能逻辑：复制上一技能，倍率上限500%。**未完成**：skill-templates.json中无此技能配置 | src/systems/SkillSystem.ts | 3.3.3 | 2h |
| 3.3.9 | ✅ 实现功法残页合成系统：残页合成学习技能 | src/systems/SkillSystem.ts | 2.5.4 | 2h |
| 3.3.10 | ✅ 实现道韵殿商店：12种商品，道韵货币购买 | src/systems/ShopSystem.ts | 3.3.3 | 2h |
| 3.3.11 | ✅ 实现道韵获取系统：混沌星Boss 60%概率1~2道韵 | src/systems/CombatSystem.ts | 3.3.10 | 1h |

### 3.4 装备套装系统

| 序号 | 任务 | 涉及文件 | 依赖 | 工时 |
|------|------|---------|------|------|
| 3.4.1 | ✅ 编写套装配置表 set-bonus.json，6套套装效果 | src/config/set-bonus.json | 无 | 3h |
| 3.4.2 | ✅ 实现 SetBonusSystem：2/4/6件触发效果 | src/systems/SetBonusSystem.ts | 3.4.1, 1.5.4 | 3h |
| 3.4.3 | ✅ 实现套装混合品质规则：按最低品质计算加成 | src/systems/SetBonusSystem.ts | 3.4.2 | 1h |
| 3.4.4 | ✅ 实现套装图纸获取：商店购买+Boss掉落 | src/systems/SetBonusSystem.ts | 3.4.1 | 2h |
| 3.4.5 | ✅ 实现套装 UI：进度/效果/图鉴 | src/ui/SetBonusPanel.vue | 3.4.2 | 2h |

### 3.5 主线任务系统（第五章~第十章）

| 序号 | 任务 | 涉及文件 | 依赖 | 工时 |
|------|------|---------|------|------|
| 3.5.1 | ✅ 编写任务配置续：第五章12个任务 | src/config/quest-config.json | Phase 2.6 | 2h |
| 3.5.2 | ✅ 编写任务配置续：第六章7个+第七章9个 | src/config/quest-config.json | 无 | 2h |
| 3.5.3 | ✅ 编写任务配置续：第八章9个+第九章11个 | src/config/quest-config.json | 无 | 2h |
| 3.5.4 | ✅ 编写任务配置续：第十章8个（天道之钥→新的旅程） | src/config/quest-config.json | 无 | 2h |
| 3.5.5 | ✅ 实现周常副本：深渊裂隙层进 | src/systems/DungeonSystem.ts | 2.5.7 | 3h |
| 3.5.6 | ✅ 实现渡劫副本：9重天劫 | src/systems/DungeonSystem.ts | 2.5.2 | 4h |
| 3.5.7 | ✅ 实现渡劫副本Boss配置：9重天劫Boss | src/config/monster-templates.json | 3.5.6 | 3h |
| 3.5.8 | ✅ 实现飞升系统：通关渡劫→飞升丹→解锁二周目 | src/systems/QuestSystem.ts | 3.5.6 | 2h |
| 3.5.9 | ✅ 实现任务引导 UI 增强：导航路由+状态标签 | src/ui/QuestPanel.vue | 3.5.1 | 2h |

### 3.6 每日任务系统

| 序号 | 任务 | 涉及文件 | 依赖 | 工时 |
|------|------|---------|------|------|
| 3.6.1 | ✅ 实现 DailyQuestSystem：每日06:00刷新3个任务 | src/systems/DailyQuestSystem.ts | 1.1.2 | 3h |
| 3.6.2 | ✅ 实现每日任务池：7类任务，奖励按境界等级动态计算 | src/systems/DailyQuestSystem.ts | 3.6.1 | 2h |
| 3.6.3 | ✅ 实现连续完成奖励：3/7/14/30天 | src/systems/DailyQuestSystem.ts | 3.6.1 | 1h |
| 3.6.4 | ✅ 实现每周限定商品：稀有材料箱/设备升级券/功法残页 | src/systems/ShopSystem.ts | 3.6.1 | 2h |
| 3.6.5 | ✅ 实现每日任务 UI：任务列表/进度/奖励/放弃 | src/ui/DailyQuestPanel.vue | 3.6.1 | 2h |

### 3.7 图纸系统与装备进化

| 序号 | 任务 | 涉及文件 | 依赖 | 工时 |
|------|------|---------|------|------|
| 3.7.1 | ✅ 实现图纸系统 BlueprintSystem（craft()有蓝图检查） | src/systems/BlueprintSystem.ts | 1.5.3 | 2h |
| 3.7.2 | ✅ 实现图纸获取渠道：Boss掉落 | src/config/monster-templates.json | 3.7.1 | 1h |
| 3.7.3 | ✅ 实现催化剂系统（craft() useCatalyst参数） | src/systems/EquipmentSystem.ts | 3.7.1 | 1h |
| 3.7.4 | ✅ 实现保护符系统（EnhanceSystem useProtectionCharm） | src/systems/EnhanceSystem.ts | 2.4.1 | 1h |

## 本阶段产出

完成 Phase 3 后，游戏具备以下可玩内容：

1. **入侵防御系统**：8个星球入侵防御，7种防御设施（各5级），巢穴摧毁机制，离线保护
2. **成就系统**：7大类70个成就（3阶段=210个目标），20个称号（10标准+10无尽），累计属性加成约+200%。**注意**：设计方案目标为115个成就，当前实现70个，需Phase 4补充45个（图鉴类/社交类/特殊挑战类）
3. **技能系统**：当前10个主动+8个被动+7个无尽技能，缺失5个高级主动技能（混沌掌/诛仙剑阵/天地归虚/万法归宗/净化之光）。打断机制、雷属性标签、功法残页合成已实现
4. **套装系统**：6套套装（练气→渡劫），2/4/6件效果，混合品质规则
5. **主线任务完整版**：11章104个任务（第零章7+第一章11+第二章9+第三章12+第四章9+第五章12+第六章7+第七章9+第八章9+第九章11+第十章8），引导从初始到飞升通关
6. **渡劫副本**：9重天劫Boss，最终挑战内容
7. **每日任务**：7类日常任务，连续完成奖励，每日/每周限定商品
8. **图纸系统**：品质锁定打造、催化剂、保护符
9. **道韵殿**：顶级材料/功法/装备商店

**预估代码量**：约5000行（不含配置JSON和样式）
**预估开发周期**：6-8周（单人）
