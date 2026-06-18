/**
 * 星渊仙途 - 物品名称映射表
 *
 * 将物品ID转换为中文名称，提供物品描述和用途
 */

/** 物品描述和用途 */
const ITEM_INFO: Record<string, { desc: string; usage?: string }> = {
  // 基础资源
  iron_ore: { desc: '玄铁星采集的基础矿石', usage: '用于冶炼精铁、打造装备' },
  copper_ore: { desc: '常见的铜矿石', usage: '冶炼铜锭的基础材料' },
  star_dust: { desc: '星辰之力凝聚的微粒', usage: '多种合成的基础材料' },
  stone: { desc: '普通的石头', usage: '建筑和合成材料' },
  wood: { desc: '结实的木材', usage: '建筑和合成材料' },
  herb: { desc: '灵植星采集的灵草', usage: '炼丹的基础材料' },
  wood_crystal: { desc: '蕴含灵力的木晶', usage: '精炼木晶精华' },
  spirit_liquid: { desc: '灵气凝聚的液体', usage: '精炼后用于炼丹' },
  spore: { desc: '灵植星特有的孢子', usage: '合成催化剂' },
  refined_iron: { desc: '冶炼后的精铁', usage: '打造装备的核心材料' },
  dark_moss: { desc: '幽冥星的特产苔藓', usage: '合成保护符' },
  soul_stone: { desc: '蕴含灵魂之力的矿石', usage: '高级合成材料' },
  ghost_fire: { desc: '幽冥星Boss掉落', usage: '高级装备打造' },
  sky_crystal: { desc: '天晶星的珍贵矿石', usage: '打造天晶套装' },
  thunder_marrow: { desc: '雷域精华', usage: '雷属性装备材料' },
  arc_stone: { desc: '蕴含雷电之力', usage: '合成保护符' },
  fire_crystal: { desc: '火山星的火属性矿石', usage: '火属性装备材料' },
  lava_essence: { desc: '熔岩精华', usage: '高级火属性合成' },
  earth_fire: { desc: '地心之火', usage: '稀有合成材料' },
  ice_stone: { desc: '冰封星的寒冰矿石', usage: '冰属性装备材料' },
  ice_soul: { desc: '冰魄精华', usage: '高级冰属性合成' },
  frost_essence: { desc: '寒霜精华', usage: '稀有合成材料' },
  chaos_stone: { desc: '混沌星的混沌矿石', usage: '顶级装备材料' },
  void_vine: { desc: '虚空中的藤蔓', usage: '高级科技研究' },
  dao_fragment: { desc: '道韵凝结的碎片', usage: '转化道韵、高级研究' },
  wind_stone: { desc: '浮空星的风属性矿石', usage: '风属性装备材料' },
  cloud_crystal: { desc: '云层中的晶体', usage: '高级合成材料' },
  sky_water: { desc: '天空之水', usage: '稀有炼丹材料' },
  abyss_stone: { desc: '深渊的矿石', usage: '顶级科技研究' },
  chaos_origin: { desc: '混沌本源之力', usage: '顶级科技和装备' },
  void_essence: { desc: '虚空精华', usage: '高级合成材料' },
  life_dew: { desc: '生命露水', usage: '合成催化剂' },

  // 加工材料
  copper_ingot: { desc: '冶炼后的铜锭', usage: '打造装备' },
  spirit_liquid_refined: { desc: '精炼后的灵液', usage: '炼丹材料' },
  wood_essence: { desc: '木晶提炼的精华', usage: '高级合成' },
  healing_pill: { desc: '恢复生命值的丹药', usage: '战斗中使用' },
  gathering_pill: { desc: '提升采集效率', usage: '采集时使用' },
  xuantie_essence: { desc: '玄铁提炼精华', usage: '高级装备打造' },
  behemoth_core: { desc: '矿脉巨兽的核心', usage: '稀有合成材料' },

  // 消耗品
  enhancementStone: { desc: '强化装备的必需品', usage: '装备强化消耗' },
  refinementStone: { desc: '重铸装备词条', usage: '装备重铸消耗' },

  // 蓝图
  blueprint_auto_origin: { desc: '起源星自动采集', usage: '解锁自动采集功能' },
  blueprint_auto_xuantie: { desc: '玄铁星自动采集', usage: '解锁自动采集功能' },
  blueprint_batch: { desc: '批量生产技术', usage: '解锁批量生产' },

  // 种子
  spirit_grass_seed: { desc: '基础灵草种子', usage: '灵田种植，产出灵草' },
  centennial_grass_seed: { desc: '百年灵草种子', usage: '灵田种植，产出百年灵草' },
  millennial_grass_seed: { desc: '千年灵草种子', usage: '灵田种植，产出千年灵草' },

  // 货币
  starCoins: { desc: '通用货币', usage: '商店购买、装备打造' },
  spiritStones: { desc: '高级货币', usage: '灵石阁购买、技能学习' },
  daoYun: { desc: '顶级货币', usage: '道韵殿购买顶级物品' },
};

const ITEM_NAMES: Record<string, string> = {
  // 基础资源
  iron_ore: '铁矿',
  copper_ore: '铜矿',
  star_dust: '星尘',
  stone: '石头',
  wood: '木材',
  herb: '灵草',
  wood_crystal: '木晶',
  spirit_liquid: '灵液',
  spore: '孢子',
  refined_iron: '精铁',
  dark_moss: '暗苔',
  soul_stone: '魂石',
  ghost_fire: '幽冥火',
  sky_crystal: '天晶',
  thunder_marrow: '雷髓',
  arc_stone: '电弧石',
  fire_crystal: '火晶石',
  lava_essence: '熔岩精华',
  earth_fire: '地心火',
  ice_stone: '玄冰石',
  ice_soul: '冰魄',
  frost_essence: '寒霜精华',
  chaos_stone: '混沌石',
  void_vine: '虚空藤',
  dao_fragment: '道韵碎片',
  wind_stone: '风灵石',
  cloud_crystal: '云晶',
  sky_water: '天空之水',
  abyss_stone: '深渊石',
  chaos_origin: '混沌本源',
  void_essence: '虚空精华',
  life_dew: '生命露水',

  // 加工材料
  copper_ingot: '铜锭',
  spirit_liquid_refined: '精炼灵液',
  wood_essence: '木晶精华',
  healing_pill: '回血丹',
  gathering_pill: '聚灵散',
  xuantie_essence: '玄铁精华',
  behemoth_core: '矿脉巨兽核心',

  // 消耗品
  enhancementStone: '强化石',
  refinementStone: '重铸石',

  // 蓝图
  blueprint_auto_origin: '起源星自动采集蓝图',
  blueprint_auto_xuantie: '玄铁星自动采集蓝图',
  blueprint_batch: '批量生产蓝图',

  // 种子
  spirit_grass_seed: '灵草种子',
  centennial_grass_seed: '百年灵草种子',
  millennial_grass_seed: '千年灵草种子',

  // 装备
  xuantie_sword: '玄铁剑',
  xuantie_helmet: '玄铁盔',
  xuantie_armor: '玄铁铠',
  xuantie_gauntlet: '玄铁护腕',
  xuantie_boot: '玄铁靴',
  xuantie_talisman: '玄铁法宝',

  // 功法
  basic_sword_art: '基础剑诀',
  gathering_art: '聚灵术',
  iron_wall_art: '铁壁功',
  sword_dance: '御剑术',
  diamond_body: '金刚护体',
  iron_shield: '天罡护体',
  thunder_strike: '雷霆万钧',
  mixed_yuan: '混元功',

  // 货币
  starCoins: '星币',
  spiritStones: '灵石',
  daoYun: '道韵',
};

/**
 * 获取物品中文名称
 */
export function getItemName(itemId: string): string {
  return ITEM_NAMES[itemId] ?? itemId;
}

/**
 * 获取物品完整信息（名称、描述、用途）
 */
export function getItemInfo(itemId: string): { name: string; desc: string; usage?: string } {
  const info = ITEM_INFO[itemId];
  return {
    name: ITEM_NAMES[itemId] ?? itemId,
    desc: info?.desc ?? '',
    usage: info?.usage,
  };
}
