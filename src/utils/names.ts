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
  alloy_ingot: { desc: '铁矿与铜矿熔炼的合金', usage: '基础装备打造' },
  refined_alloy_ingot: { desc: '加入木晶精炼的合金', usage: '精炼装备打造' },
  refined_alloy: { desc: '加入天晶精炼的高级合金', usage: '元婴期装备打造' },
  youming_alloy: { desc: '加入魂石的幽冥合金', usage: '金丹期装备打造' },
  hundun_alloy: { desc: '加入混沌石的顶级合金', usage: '顶级装备打造' },
  equipment_core: { desc: '精炼合金与幽冥火锻造', usage: '传说品质装备核心' },
  concentrated_spirit_liquid: { desc: '灵液与生命露水蒸馏提纯', usage: '丹药基础材料' },
  spirit_liquid_refined: { desc: '精炼后的灵液', usage: '炼丹材料' },
  wood_essence: { desc: '木晶提炼的精华', usage: '高级合成' },
  star_dust_essence: { desc: '星尘与暗苔萃取的精华', usage: '强化石材料' },
  soul_pill: { desc: '凝魂丹，星元获取+30%', usage: '修炼辅助' },
  dao_pill: { desc: '道韵丹，境界突破必备', usage: '境界突破' },
  thunder_pill: { desc: '雷髓丹，战斗攻击+15%', usage: '战斗辅助' },
  healing_pill: { desc: '恢复生命值的丹药', usage: '战斗中使用' },
  healing_pill_s: { desc: '生命丹（小），回复30%生命', usage: '战斗回复' },
  healing_pill_m: { desc: '生命丹（中），回复80%生命', usage: '战斗回复' },
  healing_pill_l: { desc: '生命丹（大），回复100%生命', usage: '战斗回复' },
  gathering_pill: { desc: '聚灵散，星元获取+20%', usage: '修炼辅助' },
  xuantie_essence: { desc: '玄铁提炼精华', usage: '高级装备打造' },
  behemoth_core: { desc: '矿脉巨兽的核心', usage: '稀有合成材料' },
  vine_heart: { desc: '万藤妖树的核心', usage: '稀有法宝材料' },
  alchemy_furnace_upgrade: { desc: '炼丹炉升级券', usage: '提升炼丹炉等级' },
  enhancementStone_mid: { desc: '中级强化石', usage: '+6~+10强化' },
  enhancementStone_high: { desc: '高级强化石', usage: '+11~+15强化' },
  enhancementStone_legend: { desc: '传说级强化石', usage: '+16~+25强化' },
  enhancementStone_myth: { desc: '神话级强化石', usage: '+26~+30强化' },
  protection_talisman: { desc: '强化失败防降级', usage: '+12以上强化保护' },
  catalyst: { desc: '提升打造品质概率', usage: '打造时使用' },

  // 消耗品
  enhancementStone: { desc: '强化装备的必需品', usage: '装备强化消耗' },
  refinementStone: { desc: '重铸装备词条', usage: '装备重铸消耗' },
  basic_fertilizer: { desc: '用灵草与灵液调制的基础肥料', usage: '恢复灵田营养度' },

  // 蓝图
  blueprint_auto_origin: { desc: '起源星自动采集', usage: '解锁自动采集功能' },
  blueprint_auto_xuantie: { desc: '玄铁星自动采集', usage: '解锁自动采集功能' },
  blueprint_batch: { desc: '批量生产技术', usage: '解锁批量生产' },
  blueprint_alloy_set: { desc: '合金套装图纸', usage: '打造筑基期合金套装' },
  blueprint_phantom_set: { desc: '幽冥套装图纸', usage: '打造金丹期幽冥套装' },
  blueprint_tianjing_set: { desc: '天晶套装图纸', usage: '打造元婴期天晶套装' },
  blueprint_chaos_set: { desc: '混沌套装图纸', usage: '打造化神期混沌套装' },
  blueprint_tribulation_set: { desc: '天道套装图纸', usage: '打造渡劫期天道套装' },

  // 种子
  spirit_grass_seed: { desc: '基础灵草种子', usage: '灵田种植，产出灵草' },
  spirit_liquid_root_seed: { desc: '灵液根种子', usage: '灵田种植，产出灵液' },
  wood_crystal_vine_seed: { desc: '木晶藤种子', usage: '灵田种植，产出木晶' },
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
  alloy_ingot: '合金锭',
  refined_alloy_ingot: '精炼合金锭',
  refined_alloy: '精炼合金',
  youming_alloy: '幽冥合金',
  hundun_alloy: '混沌合金',
  equipment_core: '装备核心',
  concentrated_spirit_liquid: '浓缩灵液',
  spirit_liquid_refined: '精炼灵液',
  wood_essence: '木晶精华',
  star_dust_essence: '星尘精华',
  soul_pill: '凝魂丹',
  dao_pill: '道韵丹',
  thunder_pill: '雷髓丹',
  healing_pill: '回血丹',
  healing_pill_s: '生命丹（小）',
  healing_pill_m: '生命丹（中）',
  healing_pill_l: '生命丹（大）',
  gathering_pill: '聚灵散',
  xuantie_essence: '玄铁精华',
  behemoth_core: '矿脉巨兽核心',
  vine_heart: '万藤之心',
  alchemy_furnace_upgrade: '炼丹炉升级券',
  enhancementStone_mid: '中级强化石',
  enhancementStone_high: '高级强化石',
  enhancementStone_legend: '传说强化石',
  enhancementStone_myth: '神话强化石',
  protection_talisman: '保护符',
  catalyst: '催化剂',

  // 消耗品
  enhancementStone: '强化石',
  refinementStone: '重铸石',
  basic_fertilizer: '基础肥料',

  // 蓝图
  blueprint_auto_origin: '起源星自动采集蓝图',
  blueprint_auto_xuantie: '玄铁星自动采集蓝图',
  blueprint_batch: '批量生产蓝图',
  blueprint_alloy_set: '合金套装图纸',
  blueprint_phantom_set: '幽冥套装图纸',
  blueprint_tianjing_set: '天晶套装图纸',
  blueprint_chaos_set: '混沌套装图纸',
  blueprint_tribulation_set: '天道套装图纸',

  // 种子
  spirit_grass_seed: '灵草种子',
  spirit_liquid_root_seed: '灵液根种',
  wood_crystal_vine_seed: '木晶藤种子',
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
