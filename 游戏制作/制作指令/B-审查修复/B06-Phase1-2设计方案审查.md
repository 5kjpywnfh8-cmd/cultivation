# Phase 1-2 设计方案对照审查计划

## 审查目标

逐项对比 10 个设计文档与实际代码，找出偏差、缺失、错误，输出审查报告。

## 审查规则

- 以设计方案为**权威标准**，代码为待检对象
- 每项标注：✅通过 / ⚠️偏差 / ❌缺失
- 偏差需说明：设计值 vs 实际值
- 缺失需说明：影响范围和优先级

---

## 审查矩阵

### 第一轮：核心数值与公式（优先级 P0）

| 序号 | 审查项 | 设计文档 | 涉及代码 | 审查要点 |
|------|--------|---------|----------|---------|
| R1.1 | 境界属性表 | 01-核心设计 3.5节 | realm-stats.json, RealmSystem.ts | 60级 attack/defense/hp/starYuanCost 是否与设计一致 |
| R1.2 | 境界分段公式 | 01-核心设计 3.5节 | RealmSystem.ts | 各境界段属性增长率是否匹配 |
| R1.3 | 星元需求公式 | 01-核心设计 3.5节 | realm-stats.json | 各等级星元消耗是否匹配 |
| R1.4 | 装备属性公式 | 04-装备系统 二节 | EquipmentSystem.ts | equipAttr = qualityCoeff × partCoeff × realmBase × enhanceCoeff |
| R1.5 | 品质系数表 | 04-装备系统 二节 | equipment-templates.json | 白1.0/绿1.3/蓝1.7/紫2.2/橙3.0/红4.0 |
| R1.6 | 部位系数表 | 04-装备系统 二节 | equipment-templates.json | 武器/头盔/铠甲/护腕/靴子/法宝各部位系数 |
| R1.7 | 强化系数公式 | 04-装备系统 三节 | EnhanceSystem.ts | 1.25^level，+50后衰减公式 |
| R1.8 | 强化成功率公式 | 04-装备系统 三节 | EnhanceSystem.ts | max(5%, 100% - level × 0.5%) |
| R1.9 | 强化消耗公式 | 04-装备系统 三节 | enhance-config.json | 强化石和星币消耗公式 |
| R1.10 | 战斗伤害公式 | 06-战斗系统 1节 | CombatSystem.ts | actualDmg = atk × skill × (1-reduction) × crit |
| R1.11 | 减伤率公式 | 06-战斗系统 1节 | CombatSystem.ts | def / (def + 1000 + atkLvl × 50) |
| R1.12 | 暴击约束 | 06-战斗系统 1节 | CombatSystem.ts | 软上限30% / 硬上限80% |
| R1.13 | 生产速度公式 | 03-生产链 三节 | ProductionSystem.ts | baseTime / 设备 / 折叠器 / 蓝图 / 传送门 |
| R1.14 | 设备加速系数 | 03-生产链 三节 | recipe-config.json | 熔炼0.2/蒸馏0.2/萃取0.15/精炼0.15/炼丹0/锻造0 |
| R1.15 | 词条数值范围 | 04-装备系统 四节 | AffixSystem.ts | 13种主词条 min/max/权重 |
| R1.16 | 属性软硬上限 | 04-装备系统 四节 | CombatSystem.ts | 暴击30/80、穿透30/75、闪避25/50 |
| R1.17 | Boss数值 | 06-战斗系统 2节 | monster-templates.json | 9个Boss的 atk/def/hp/skills/drops |
| R1.18 | 科技树效果 | 12-科技树 二节 | tech-tree.json | 18个节点的效果数值和前置条件 |

### 第二轮：配置数据完整性（优先级 P0）

| 序号 | 审查项 | 设计文档 | 涉及代码 | 审查要点 |
|------|--------|---------|----------|---------|
| R2.1 | 星球数量与资源 | 02-星球资源 一节 | planet-config.json | 10个星球、每星球3种资源、采集倍率 |
| R2.2 | 怪物配置 | 06-战斗系统 2节 | monster-templates.json | 每星球2种普通怪物 + Boss，drops完整 |
| R2.3 | 生产配方 | 03-生产链 四节 | recipe-config.json | 三条主线22个配方的材料/时间/产出/设备 |
| R2.4 | 商店商品 | 05-商店系统 二节 | shop-config.json | 基础商店+灵石阁全部商品、价格、解锁条件 |
| R2.5 | 技能配置 | 07-技能系统 二节 | skill-templates.json | 8个技能的倍率/冷却/效果/解锁条件 |
| R2.6 | 任务配置 | 08-任务系统 三节 | quest-config.json | 5章48个任务的目标/奖励/解锁链 |
| R2.7 | 强化配置 | 04-装备系统 三节 | enhance-config.json | 各周目上限、失败惩罚、消耗公式 |

### 第三轮：系统功能完整性（优先级 P1）

| 序号 | 审查项 | 设计文档 | 涉及代码 | 审查要点 |
|------|--------|---------|----------|---------|
| R3.1 | 离线收益 | 01-核心设计 6节 | ResourceSystem.ts, SaveSystem.ts | 离线采集系数、离线上限(8-32h)、离线星币 |
| R3.2 | 自动采集 | 02-星球资源 三节 | ResourceSystem.ts | 手动50%速率、离线系数、开关切换 |
| R3.3 | 资源再生 | 02-星球资源 三节 | ResourceSystem.ts | 基础资源1%/h再生、枯竭10%产出 |
| R3.4 | 天气系统 | 02-星球资源 五节 | WeatherSystem.ts | 60min周期、7种天气、专属资源解锁 |
| R3.5 | 装备打造品质 | 04-装备系统 二节 | EquipmentSystem.ts | 白40%/绿30%/蓝18%/紫9%/橙2.5%/红0.5% |
| R3.6 | 装备分解/出售 | 04-装备系统 二节 | EquipmentSystem.ts | 分解返还30%材料+50%强化石、出售价格 |
| R3.7 | 词条重铸 | 04-装备系统 四节 | AffixSystem.ts | 消耗重铸石、锁定1-2词条、锁定费用翻倍 |
| R3.8 | 特殊词条 | 04-装备系统 四节 | AffixSystem.ts | 8种正负面效果、互斥组规则 |
| R3.9 | Boss技能系统 | 06-战斗系统 2节 | BossSystem.ts | 每Boss 3-5技能、冷却/优先级/HP触发 |
| R3.10 | 状态效果 | 06-战斗系统 2节 | StatusEffectSystem.ts | 7种效果、DoT公式、Boss控制免疫5s |
| R3.11 | 副本系统 | 06-战斗系统 三节 | DungeonSystem.ts | 8个副本、每日/每周次数、奖励 |
| R3.12 | 技能槽管理 | 07-技能系统 二节 | SkillSystem.ts | 练气1主动→筑基2→金丹3、被动槽 |
| R3.13 | 技能冷却缩减 | 07-技能系统 三节 | SkillSystem.ts | finalCD = baseCD × (1-CDR)，上限50% |
| R3.14 | 被动技能叠加 | 07-技能系统 三节 | SkillSystem.ts | 聚灵术/铁壁功/天罡/混元 modifier 叠加 |
| R3.15 | 任务状态机 | 08-任务系统 三节 | QuestSystem.ts | locked→active→completed→claimed |
| R3.16 | 任务跳过 | 08-任务系统 三节 | QuestSystem.ts | 卡关30min、星币×5或10灵石 |
| R3.17 | 科技树前置依赖 | 12-科技树 二节 | TechTreeSystem.ts | 前置节点校验、研究点扣除 |
| R3.18 | 研究台等级 | 12-科技树 三节 | TechTreeSystem.ts | 4级(0.5/1.5/4/10点/秒) |
| R3.19 | 星舟升级 | 02-星球资源 四节 | TransportSystem.ts | 5级(20/50/100/200/500)、运输时间5s |
| R3.20 | 灵田系统 | 02-星球资源 四节 | FarmSystem.ts | 12块灵田、3种种子、生长周期、自动补种 |

### 第四轮：UI 完整性（优先级 P1）

| 序号 | 审查项 | 设计文档 | 涉及代码 | 审查要点 |
|------|--------|---------|----------|---------|
| R4.1 | 主界面布局 | 补充-UI布局 | App.vue | 顶栏/侧边导航/内容区/底栏、响应式 |
| R4.2 | 境界面板 | 补充-UI布局 | RealmPanel.vue | 境界名/属性/星元进度/突破按钮 |
| R4.3 | 星球面板 | 补充-UI布局 | PlanetPanel.vue | 星球切换/资源列表/采集/天气/自动采集 |
| R4.4 | 装备面板 | 补充-UI布局 | EquipmentPanel.vue | 6槽位/打造/背包/穿戴/分解/出售 |
| R4.5 | 强化面板 | 补充-UI布局 | EnhancePanel.vue | 选择装备/成功率/消耗/强化按钮 |
| R4.6 | 战斗面板 | 补充-UI布局 | CombatPanel.vue | 血条/伤害飘字/战斗日志/Boss列表 |
| R4.7 | 商店面板 | 补充-UI布局 | ShopPanel.vue | 分页/价格/购买/出售/余额 |
| R4.8 | 生产面板 | 补充-UI布局 | ProductionPanel.vue | 设备列表/配方/队列/进度/一键收取 |
| R4.9 | 天气面板 | 补充-UI布局 | WeatherPanel.vue | 天气图标/倒计时/加成提示 |
| R4.10 | 任务面板 | 补充-UI布局 | QuestPanel.vue | 章节列表/当前任务/进度/领奖 |
| R4.11 | 科技树面板 | 补充-UI布局 | TechTreePanel.vue | 三列树状图/节点状态/研发 |
| R4.12 | 技能面板 | 补充-UI布局 | SkillPanel.vue | 主动栏/被动列表/冷却/学习/释放 |
| R4.13 | 灵田面板 | 补充-UI布局 | FarmPanel.vue | 格子布局/种植/收获/进度 |
| R4.14 | 数值格式化 | 01-核心设计 10节 | formatters.ts, ScientificNumber.ts | K/M/B/T显示、大数防溢出 |
| R4.15 | 新手引导 | 08-任务系统 零章 | TutorialSystem.ts, TutorialPanel.vue | 8步引导流程 |

### 第五轮：存档与系统集成（优先级 P2）

| 序号 | 审查项 | 设计文档 | 涉及代码 | 审查要点 |
|------|--------|---------|----------|---------|
| R5.1 | PlayerState结构 | 补充-存档结构 | GameState.ts | 所有字段是否完整、类型是否正确 |
| R5.2 | 存档序列化 | 补充-存档结构 | SaveSystem.ts | save/load/迁移/校验/备份 |
| R5.3 | 自动存档 | 补充-存档结构 | SaveSystem.ts | 30s间隔、beforeunload |
| R5.4 | 存档导入导出 | 补充-存档结构 | SaveSystem.ts | JSON格式、校验 |
| R5.5 | 系统注册顺序 | 01-核心设计 | main.ts / App.vue | Realm→Resource→Combat→Production→Quest |
| R5.6 | 事件总线 | 01-核心设计 | EventBus.ts | on/off/emit/priority/once |
| R5.7 | 游戏主循环 | 01-核心设计 | GameLoop.ts | rAF、dt clamp、pause/resume |

---

## 执行方式

每轮执行步骤：

1. **读取设计文档**：提取该审查项的设计要求（数值、公式、行为）
2. **读取对应代码**：检查实际实现
3. **逐项比对**：标注 ✅/⚠️/❌
4. **输出报告**：按表格格式记录偏差详情

## 预期产出

- `B06-审查报告-核心数值.md` — 第一轮结果
- `B06-审查报告-配置数据.md` — 第二轮结果
- `B06-审查报告-系统功能.md` — 第三轮结果
- `B06-审查报告-UI完整性.md` — 第四轮结果
- `B06-审查报告-存档集成.md` — 第五轮结果

## 优先级说明

| 优先级 | 含义 | 处理方式 |
|--------|------|---------|
| P0 | 数值/公式错误直接影响游戏平衡 | 立即修复 |
| P1 | 功能缺失或行为偏差 | 记录并排期修复 |
| P2 | 集成/存档/边缘场景 | 低优先级修复 |
