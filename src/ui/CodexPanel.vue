<script setup lang="ts">
/**
 * 图鉴系统 UI
 *
 * 功能：
 * - 材料/装备/怪物/功法/星球 五大图鉴
 * - 每类进度条 + 收集计数
 * - 奖励里程碑显示与领取
 * - 未发现条目显示为 ???
 */

import { ref, computed } from 'vue';

// ==================== 类型 ====================

type CodexCategory = 'materials' | 'equipment' | 'monsters' | 'skills' | 'planets';

interface CodexEntryData {
  id: string;
  name: string;
  icon: string;
  description: string;
  category: string;
  details?: Record<string, string>;
}

interface CodexReward {
  id: string;
  threshold: number;
  rewardType: 'title' | 'item' | 'achievement_points';
  rewardId: string;
  rewardAmount?: number;
  claimed: boolean;
}

interface CategoryConfig {
  name: string;
  icon: string;
  rewards: CodexReward[];
}

// ==================== Props / Emits ====================

const props = defineProps<{
  discoveredMaterials: Set<string>;
  discoveredEquipment: Set<string>;
  discoveredMonsters: Set<string>;
  discoveredSkills: Set<string>;
  discoveredPlanets: Set<string>;
  categoryConfigs: Record<CodexCategory, CategoryConfig>;
  claimReward: (category: CodexCategory, rewardId: string) => boolean;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
}>();

// ==================== 标签页 ====================

const activeTab = ref<CodexCategory>('materials');

const tabs: { id: CodexCategory; label: string }[] = [
  { id: 'materials', label: '📦 材料' },
  { id: 'equipment', label: '🛡 装备' },
  { id: 'monsters', label: '👾 怪物' },
  { id: 'skills', label: '📖 功法' },
  { id: 'planets', label: '🌍 星球' },
];

// ==================== 条目数据库 ====================

/** 材料图标映射 */
const MATERIAL_ICONS: Record<string, string> = {
  iron_ore: '⛏', copper_ore: '⛏', spirit_herb: '🌿', star_dust: '✨',
  void_crystal: '🔮', refined_iron: '🔩', wood_crystal: '🪵',
  spirit_liquid: '💧', spore: '🍄', life_dew: '💧', soul_stone: '💀',
  dark_moss: '🌿', ghost_fire: '🔥', sky_crystal: '⚡', thunder_marrow: '⚡',
  arc_stone: '🪨', fire_crystal: '🔥', lava_essence: '🌋',
  earth_fire: '🔥', ice_stone: '❄', ice_soul: '❄', frost_essence: '❄',
  chaos_stone: '🌀', void_vine: '🌿', dao_fragment: '📜',
  wind_stone: '💨', cloud_crystal: '☁', sky_water: '💧',
  abyss_stone: '🪨', chaos_origin: '🌀', void_essence: '🔮',
  enhancementStone: '💎', breakthrough_stone: '🌟',
  evolution_essence: '🔮', star_core_fragment: '💫',
  nether_stone: '💀', thunder_blood: '🩸', life_essence: '❤',
  primordial_essence: '✴',
};

/** 材料描述 */
const MATERIAL_DESC: Record<string, string> = {
  iron_ore: '基础矿物，用于打造装备', copper_ore: '稀有矿物，用于高级装备',
  spirit_herb: '基础药材，用于炼丹', star_dust: '星辉结晶，用于合成',
  void_crystal: '虚空产物，用于虚空装备', refined_iron: '精炼金属，合金材料',
  wood_crystal: '木属性晶石', spirit_liquid: '灵泉精华，炼丹材料',
  spore: '灵植孢子', life_dew: '生命露水，炼丹材料',
  soul_stone: '灵魂凝石', dark_moss: '幽冥特产药材',
  ghost_fire: '冥界火种', sky_crystal: '天晶星特产',
  thunder_marrow: '雷属性材料', arc_stone: '弧光石',
  fire_crystal: '火属性晶石', lava_essence: '熔岩精华',
  earth_fire: '地火之源', ice_stone: '冰属性石头',
  ice_soul: '冰魂结晶', frost_essence: '霜华精华',
  chaos_stone: '混沌之石', void_vine: '虚空藤蔓',
  dao_fragment: '道韵碎片', wind_stone: '风属性石头',
  cloud_crystal: '云晶石', sky_water: '天水精华',
  abyss_stone: '深渊之石', chaos_origin: '混沌本源',
  void_essence: '虚空精华', enhancementStone: '用于装备强化',
  breakthrough_stone: '用于境界突破', evolution_essence: '用于功法进化',
  star_core_fragment: '用于装备进化', nether_stone: '用于护甲进化',
  thunder_blood: '用于饰品进化', life_essence: '用于头盔进化',
  primordial_essence: '用于升级太古品质',
};

/** 装备数据 */
const EQUIPMENT_DATA: Record<string, { name: string; icon: string; slot: string; realm: string }> = {
  xuantie_sword: { name: '玄铁剑', icon: '⚔', slot: '武器', realm: '练气' },
  xuantie_helmet: { name: '玄铁盔', icon: '🪖', slot: '头盔', realm: '练气' },
  xuantie_armor: { name: '玄铁铠', icon: '🛡', slot: '护甲', realm: '练气' },
  xuantie_gauntlet: { name: '玄铁护腕', icon: '🧤', slot: '护腕', realm: '练气' },
  xuantie_boot: { name: '玄铁靴', icon: '👢', slot: '靴子', realm: '练气' },
  xuantie_talisman: { name: '玄铁法宝', icon: '📿', slot: '法宝', realm: '练气' },
  alloy_sword: { name: '合金剑', icon: '⚔', slot: '武器', realm: '筑基' },
  alloy_helmet: { name: '合金盔', icon: '🪖', slot: '头盔', realm: '筑基' },
  alloy_armor: { name: '合金铠', icon: '🛡', slot: '护甲', realm: '筑基' },
  alloy_gauntlet: { name: '合金护腕', icon: '🧤', slot: '护腕', realm: '筑基' },
  alloy_boot: { name: '合金靴', icon: '👢', slot: '靴子', realm: '筑基' },
  alloy_talisman: { name: '合金法宝', icon: '📿', slot: '法宝', realm: '筑基' },
  phantom_sword: { name: '幽冥剑', icon: '⚔', slot: '武器', realm: '金丹' },
  phantom_helmet: { name: '幽冥盔', icon: '🪖', slot: '头盔', realm: '金丹' },
  phantom_armor: { name: '幽冥铠', icon: '🛡', slot: '护甲', realm: '金丹' },
  phantom_gauntlet: { name: '幽冥护腕', icon: '🧤', slot: '护腕', realm: '金丹' },
  phantom_boot: { name: '幽冥靴', icon: '👢', slot: '靴子', realm: '金丹' },
  phantom_talisman: { name: '幽冥法宝', icon: '📿', slot: '法宝', realm: '金丹' },
  tianjing_sword: { name: '天晶剑', icon: '⚔', slot: '武器', realm: '元婴' },
  tianjing_helmet: { name: '天晶盔', icon: '🪖', slot: '头盔', realm: '元婴' },
  tianjing_armor: { name: '天晶铠', icon: '🛡', slot: '护甲', realm: '元婴' },
  tianjing_gauntlet: { name: '天晶护腕', icon: '🧤', slot: '护腕', realm: '元婴' },
  tianjing_boot: { name: '天晶靴', icon: '👢', slot: '靴子', realm: '元婴' },
  tianjing_talisman: { name: '天晶法宝', icon: '📿', slot: '法宝', realm: '元婴' },
  chaos_sword: { name: '混沌剑', icon: '⚔', slot: '武器', realm: '化神' },
  chaos_helmet: { name: '混沌盔', icon: '🪖', slot: '头盔', realm: '化神' },
  chaos_armor: { name: '混沌铠', icon: '🛡', slot: '护甲', realm: '化神' },
  chaos_gauntlet: { name: '混沌护腕', icon: '🧤', slot: '护腕', realm: '化神' },
  chaos_boot: { name: '混沌靴', icon: '👢', slot: '靴子', realm: '化神' },
  chaos_talisman: { name: '混沌法宝', icon: '📿', slot: '法宝', realm: '化神' },
};

/** 怪物数据 */
const MONSTER_DATA: Record<string, { name: string; icon: string; planet: string; type: string }> = {
  origin_slime: { name: '史莱姆', icon: '🟢', planet: '起源星', type: '普通' },
  origin_goblin: { name: '哥布林', icon: '👹', planet: '起源星', type: '普通' },
  xuantie_beetle: { name: '玄铁甲虫', icon: '🪲', planet: '玄铁星', type: '普通' },
  xuantie_golem: { name: '玄铁傀儡', icon: '🗿', planet: '玄铁星', type: '普通' },
  lingzhi_vine: { name: '灵藤', icon: '🌿', planet: '碧木星', type: '普通' },
  lingzhi_guardian: { name: '灵植守卫', icon: '🌳', planet: '碧木星', type: '普通' },
  youming_ghost: { name: '幽冥鬼', icon: '👻', planet: '幽冥星', type: '普通' },
  youming_knight: { name: '幽冥骑士', icon: '🗡', planet: '幽冥星', type: '普通' },
  tianjing_elemental: { name: '天晶元素', icon: '⚡', planet: '天晶星', type: '普通' },
  tianjing_golem: { name: '天晶傀儡', icon: '🗿', planet: '天晶星', type: '普通' },
  huoshan_slime: { name: '熔岩史莱姆', icon: '🔴', planet: '炎狱星', type: '普通' },
  huoshan_golem: { name: '火山傀儡', icon: '🗿', planet: '炎狱星', type: '普通' },
  bingfeng_wolf: { name: '冰原狼', icon: '🐺', planet: '冰封星', type: '普通' },
  bingfeng_golem: { name: '冰封傀儡', icon: '🗿', planet: '冰封星', type: '普通' },
  bingfeng_spider: { name: '冰晶蜘蛛', icon: '🕷', planet: '冰封星', type: '精英' },
  hundun_beast: { name: '混沌兽', icon: '🌀', planet: '混沌星', type: '普通' },
  hundun_rift: { name: '混沌裂隙', icon: '🕳', planet: '混沌星', type: '普通' },
  hundun_walker: { name: '虚空行者', icon: '👁', planet: '混沌星', type: '精英' },
  fukong_bird: { name: '浮空鸟', icon: '🦅', planet: '浮空星', type: '普通' },
  fukong_elemental: { name: '浮空元素', icon: '💨', planet: '浮空星', type: '普通' },
  fukong_giant: { name: '云中巨人', icon: '🏔', planet: '浮空星', type: '精英' },
  shenyuan_horror: { name: '深渊恐惧', icon: '😱', planet: '深渊星', type: '普通' },
  shenyuan_guardian: { name: '深渊守卫', icon: '🛡', planet: '深渊星', type: '普通' },
  shenyu_angel: { name: '神域天使', icon: '👼', planet: '神域星', type: '普通' },
  shenyu_sentinel: { name: '神域哨兵', icon: '⚔', planet: '神域星', type: '普通' },
  xuming_shadow: { name: '虚明暗影', icon: '🌑', planet: '虚明星', type: '普通' },
  xuming_guardian: { name: '本源守卫', icon: '🛡', planet: '虚明星', type: '普通' },
  // Boss
  boss_1: { name: '矿脉巨兽', icon: '🗿', planet: '玄铁星', type: 'Boss' },
  boss_2: { name: '万藤之母', icon: '🌳', planet: '碧木星', type: 'Boss' },
  boss_3: { name: '冥焰领主', icon: '🔥', planet: '幽冥星', type: 'Boss' },
  boss_4: { name: '雷霆之主', icon: '⚡', planet: '天晶星', type: 'Boss' },
  boss_5: { name: '混沌古神', icon: '🌀', planet: '混沌星', type: 'Boss' },
  boss_6: { name: '炎狱魔君', icon: '🔥', planet: '炎狱星', type: 'Boss' },
  boss_7: { name: '冰霜霸主', icon: '❄', planet: '冰封星', type: 'Boss' },
  boss_8: { name: '虚空领主', icon: '🕳', planet: '浮空星', type: 'Boss' },
  boss_9: { name: '混沌始祖', icon: '🌀', planet: '混沌星', type: 'Boss' },
  boss_10: { name: '深渊主宰', icon: '💀', planet: '深渊星', type: 'Boss' },
};

/** 功法数据 */
const SKILL_DATA: Record<string, { name: string; icon: string; type: string; description: string }> = {
  basic_sword_art: { name: '基础剑诀', icon: '⚔', type: '主动', description: '基础攻击技能，造成120%伤害' },
  gathering_art: { name: '聚灵术', icon: '✨', type: '被动', description: '被动提升星元获取10%' },
  spirit_focus: { name: '凝神诀', icon: '🧘', type: '被动', description: '被动提升星元获取20%' },
  harmony_art: { name: '天人合一', icon: '☯', type: '被动', description: '被动提升星元获取30%' },
  dao_heart: { name: '道韵心法', icon: '📜', type: '被动', description: '被动提升星元获取50%' },
  iron_wall_art: { name: '铁壁功', icon: '🛡', type: '被动', description: '被动提升防御15%' },
  starfire: { name: '星火术', icon: '🔥', type: '主动', description: '星火攻击，造成200%伤害，附加灼烧' },
  swift_step: { name: '疾风步', icon: '💨', type: '主动', description: '提升闪避30%，持续5秒' },
  ice_arts: { name: '玄冰诀', icon: '❄', type: '主动', description: '玄冰攻击，造成250%伤害，减速50%' },
  sword_dance: { name: '御剑术', icon: '⚔', type: '主动', description: '御剑攻击，造成350%伤害，附加流血' },
  diamond_body: { name: '金刚护体', icon: '💎', type: '主动', description: '无敌2秒' },
  ice_palm: { name: '玄冰掌', icon: '🤚', type: '主动', description: '玄冰掌攻击，造成180%伤害，击退+减速' },
  iron_shield: { name: '天罡护体', icon: '🛡', type: '被动', description: '被动减伤20%' },
  thunder_guide: { name: '雷引术', icon: '⚡', type: '主动', description: '雷引攻击，造成300%伤害，麻痹1秒' },
  thunder_strike: { name: '雷霆万钧', icon: '⚡', type: '主动', description: '雷霆攻击，造成500%伤害，眩晕2秒' },
  mixed_yuan: { name: '混元功', icon: '🌀', type: '被动', description: '被动全属性+15%' },
  void_slash: { name: '破空斩', icon: '💫', type: '主动', description: '破空攻击，造成700%伤害，无视30%防御' },
  immortal_body: { name: '不灭金身', icon: '🛡', type: '被动', description: '致死时免疫1次伤害（5分钟冷却）' },
  endless_slash: { name: '无尽斩', icon: '⚔', type: '主动', description: '无尽之力斩击，造成2000%伤害' },
  endless_shield: { name: '无尽护盾', icon: '🛡', type: '主动', description: '生成护盾，吸收100%最大生命值伤害' },
  endless_regen: { name: '无尽回复', icon: '💚', type: '主动', description: '每秒回复10%最大生命值，持续10秒' },
  endless_power: { name: '无尽之力', icon: '💪', type: '主动', description: '全属性+50%，持续30秒' },
  endless_domain: { name: '无尽领域', icon: '🌐', type: '主动', description: '对周围敌人造成1500%范围伤害' },
  endless_reincarnation: { name: '无尽轮回', icon: '🔄', type: '被动', description: '死亡时自动复活并回复100%生命' },
  endless_eternal: { name: '无尽永恒', icon: '♾', type: '主动', description: '全属性×2，持续60秒' },
};

/** 星球数据 */
const PLANET_DATA: Record<string, { name: string; icon: string; description: string }> = {
  origin: { name: '起源星', icon: '🌍', description: '修仙者的起点，灵气稀薄' },
  xuantie: { name: '玄铁星', icon: '⛏', description: '矿脉丰富的星球，盛产玄铁' },
  lingzhi: { name: '碧木星', icon: '🌳', description: '灵植繁茂的星球' },
  youming: { name: '幽冥星', icon: '💀', description: '阴气弥漫的冥界星球' },
  tianjing: { name: '天晶星', icon: '⚡', description: '雷霆肆虐的星球' },
  huoshan: { name: '炎狱星', icon: '🌋', description: '岩浆翻涌的火山星球' },
  bingfeng: { name: '冰封星', icon: '❄', description: '万年冰封的极寒星球' },
  hundun: { name: '混沌星', icon: '🌀', description: '混沌之气弥漫的星球' },
  fukong: { name: '浮空星', icon: '☁', description: '漂浮在虚空中的星球' },
  shenyuan: { name: '深渊星', icon: '🕳', description: '深渊之力侵蚀的星球' },
  shenyu: { name: '神域星', icon: '✨', description: '传说中的神圣星球' },
  xuming: { name: '虚明星', icon: '🌑', description: '虚实交织的神秘星球' },
};

// ==================== 当前标签的已发现集合 ====================

const currentDiscovered = computed(() => {
  switch (activeTab.value) {
    case 'materials': return props.discoveredMaterials;
    case 'equipment': return props.discoveredEquipment;
    case 'monsters': return props.discoveredMonsters;
    case 'skills': return props.discoveredSkills;
    case 'planets': return props.discoveredPlanets;
    default: return new Set<string>();
  }
});

/** 当前类别的全部条目 */
const currentEntries = computed<CodexEntryData[]>(() => {
  switch (activeTab.value) {
    case 'materials':
      return Object.entries(MATERIAL_DATA).map(([id, d]) => ({
        id, name: d.name, icon: d.icon, description: d.description, category: '材料',
      }));
    case 'equipment':
      return Object.entries(EQUIPMENT_DATA).map(([id, d]) => ({
        id, name: d.name, icon: d.icon, description: `${d.slot} · ${d.realm}`,
        category: d.realm, details: { 部位: d.slot, 境界: d.realm },
      }));
    case 'monsters':
      return Object.entries(MONSTER_DATA).map(([id, d]) => ({
        id, name: d.name, icon: d.icon, description: `${d.planet} ${d.type}怪物`,
        category: d.type, details: { 星球: d.planet, 类型: d.type },
      }));
    case 'skills':
      return Object.entries(SKILL_DATA).map(([id, d]) => ({
        id, name: d.name, icon: d.icon, description: d.description,
        category: d.type, details: { 类型: d.type },
      }));
    case 'planets':
      return Object.entries(PLANET_DATA).map(([id, d]) => ({
        id, name: d.name, icon: d.icon, description: d.description, category: '星球',
      }));
    default:
      return [];
  }
});

/** 条目按发现/未发现排序，已发现的在前 */
const sortedEntries = computed(() => {
  const discovered = currentDiscovered.value;
  const entries = currentEntries.value.map(e => ({
    ...e,
    discovered: discovered.has(e.id),
  }));
  // 已发现在前，未发现在后
  return [
    ...entries.filter(e => e.discovered),
    ...entries.filter(e => !e.discovered),
  ];
});

// ==================== 进度 ====================

const progress = computed(() => {
  const total = currentEntries.value.length;
  const found = currentDiscovered.value.size;
  return {
    found,
    total,
    percentage: total > 0 ? Math.round((found / total) * 100) : 0,
  };
});

// ==================== 奖励 ====================

const currentRewards = computed(() => {
  return props.categoryConfigs[activeTab.value]?.rewards ?? [];
});

const categoryFoundCount = computed(() => currentDiscovered.value.size);

/** 奖励类型显示文本 */
function rewardLabel(reward: CodexReward): string {
  switch (reward.rewardType) {
    case 'achievement_points': return `灵石 ×${reward.rewardAmount ?? 50}`;
    case 'title': return `称号解锁`;
    case 'item': return `道具奖励`;
    default: return '奖励';
  }
}

/** 奖励类型图标 */
function rewardIcon(reward: CodexReward): string {
  switch (reward.rewardType) {
    case 'achievement_points': return '💎';
    case 'title': return '👑';
    case 'item': return '🎁';
    default: return '🎁';
  }
}

/** 是否可领取 */
function canClaim(reward: CodexReward): boolean {
  return !reward.claimed && categoryFoundCount.value >= reward.threshold;
}

/** 是否未达标 */
function isLocked(reward: CodexReward): boolean {
  return !reward.claimed && categoryFoundCount.value < reward.threshold;
}

/** 领取奖励 */
function handleClaim(reward: CodexReward) {
  if (canClaim(reward)) {
    props.claimReward(activeTab.value, reward.id);
  }
}

// ==================== 材料数据辅助 ====================

const MATERIAL_DATA: Record<string, { name: string; icon: string; description: string }> = {};
for (const [id, name] of Object.entries({
  iron_ore: '玄铁矿', copper_ore: '赤铜矿', spirit_herb: '灵草', star_dust: '星尘',
  void_crystal: '虚空晶石', refined_iron: '精炼铁', wood_crystal: '木晶',
  spirit_liquid: '灵液', spore: '孢子', life_dew: '生命露', soul_stone: '魂石',
  dark_moss: '暗苔', ghost_fire: '鬼火', sky_crystal: '天晶', thunder_marrow: '雷髓',
  arc_stone: '弧石', fire_crystal: '火晶', lava_essence: '熔岩精华',
  earth_fire: '地火', ice_stone: '冰石', ice_soul: '冰魂', frost_essence: '霜华',
  chaos_stone: '混沌石', void_vine: '虚藤', dao_fragment: '道碎片',
  wind_stone: '风石', cloud_crystal: '云晶', sky_water: '天水',
  abyss_stone: '深渊石', chaos_origin: '混沌本源', void_essence: '虚空精华',
  enhancementStone: '强化石', breakthrough_stone: '突破石',
  evolution_essence: '进化精华', star_core_fragment: '星核碎片',
  nether_stone: '冥界之石', thunder_blood: '雷神之血', life_essence: '生命精华',
  primordial_essence: '太古精华',
})) {
  MATERIAL_DATA[id] = {
    name,
    icon: MATERIAL_ICONS[id] ?? '📦',
    description: MATERIAL_DESC[id] ?? '材料',
  };
}

// ==================== 筛选 ====================

const filterCategory = ref<string>('all');

const filterOptions = computed(() => {
  const cats = new Set(currentEntries.value.map(e => e.category));
  return ['all', ...Array.from(cats)];
});

const filteredEntries = computed(() => {
  if (filterCategory.value === 'all') return sortedEntries.value;
  return sortedEntries.value.filter(e => e.category === filterCategory.value);
});

// 切换标签时重置筛选
function switchTab(tab: CodexCategory) {
  activeTab.value = tab;
  filterCategory.value = 'all';
}
</script>

<template>
  <Teleport to="body">
    <div class="codex-overlay" @click.self="emit('close')">
      <div class="codex-panel">
        <!-- 标题栏 -->
        <div class="codex-header">
          <h2>📚 图鉴</h2>
          <button class="btn-close" @click="emit('close')">&times;</button>
        </div>

        <!-- 总进度 -->
        <div class="total-progress">
          <div class="progress-bar">
            <div class="progress-fill" :style="{ width: progress.percentage + '%' }"></div>
          </div>
          <span class="progress-label">
            {{ progress.found }}/{{ progress.total }} ({{ progress.percentage }}%)
          </span>
        </div>

        <!-- 标签页 -->
        <div class="codex-tabs">
          <button
            v-for="tab in tabs"
            :key="tab.id"
            class="tab-btn"
            :class="{ active: activeTab === tab.id }"
            @click="switchTab(tab.id)"
          >
            {{ tab.label }}
          </button>
        </div>

        <!-- 筛选条 -->
        <div v-if="filterOptions.length > 2" class="filter-bar">
          <button
            v-for="cat in filterOptions"
            :key="cat"
            class="filter-chip"
            :class="{ active: filterCategory === cat }"
            @click="filterCategory = cat"
          >
            {{ cat === 'all' ? '全部' : cat }}
          </button>
        </div>

        <!-- 奖励里程碑 -->
        <div class="rewards-section">
          <div class="rewards-title">🎁 收集奖励</div>
          <div class="rewards-list">
            <div
              v-for="reward in currentRewards"
              :key="reward.id"
              class="reward-item"
              :class="{ claimed: reward.claimed, claimable: canClaim(reward), locked: isLocked(reward) }"
            >
              <div class="reward-threshold">{{ reward.threshold }}个</div>
              <div class="reward-info">
                <span class="reward-icon">{{ rewardIcon(reward) }}</span>
                <span class="reward-text">{{ rewardLabel(reward) }}</span>
              </div>
              <button
                v-if="canClaim(reward)"
                class="btn-claim"
                @click="handleClaim(reward)"
              >
                领取
              </button>
              <span v-else-if="reward.claimed" class="claimed-badge">✅</span>
              <span v-else class="locked-badge">{{ categoryFoundCount }}/{{ reward.threshold }}</span>
            </div>
          </div>
        </div>

        <!-- 条目列表 -->
        <div class="codex-list">
          <div
            v-for="entry in filteredEntries"
            :key="entry.id"
            class="codex-item"
            :class="{ undiscovered: !entry.discovered }"
          >
            <div class="item-icon">{{ entry.discovered ? entry.icon : '❓' }}</div>
            <div class="item-info">
              <div class="item-name">{{ entry.discovered ? entry.name : '???' }}</div>
              <div class="item-desc">{{ entry.discovered ? entry.description : '尚未发现' }}</div>
              <div v-if="entry.discovered && entry.details" class="item-details">
                <span v-for="(val, key) in entry.details" :key="key" class="detail-tag">
                  {{ key }}: {{ val }}
                </span>
              </div>
            </div>
          </div>

          <div v-if="filteredEntries.length === 0" class="empty-state">
            暂无条目
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.codex-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.8);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.codex-panel {
  background: var(--bg-body, #1a1a2e);
  border: 2px solid var(--border-subtle, #333);
  border-radius: 12px;
  width: 90%;
  max-width: 640px;
  max-height: 85vh;
  display: flex;
  flex-direction: column;
}

.codex-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 1rem;
  border-bottom: 1px solid var(--border-subtle, #333);
  flex-shrink: 0;
}

.codex-header h2 {
  margin: 0;
  color: var(--color-gold, #ffd700);
  font-size: 1.1rem;
}

.btn-close {
  background: none;
  border: none;
  color: var(--text-dimmer, #888);
  font-size: 1.5rem;
  cursor: pointer;
  line-height: 1;
  padding: 0 4px;
}

.btn-close:hover {
  color: #fff;
}

/* 进度条 */
.total-progress {
  position: relative;
  margin: 0.5rem 1rem;
  flex-shrink: 0;
}

.progress-bar {
  height: 20px;
  background: var(--border-subtle, #333);
  border-radius: 10px;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--color-gold, #ffd700) 0%, var(--accent-orange, #ff8c00) 100%);
  border-radius: 10px;
  transition: width 0.3s ease;
}

.progress-label {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-size: 0.75rem;
  font-weight: 600;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6);
}

/* 标签页 */
.codex-tabs {
  display: flex;
  border-bottom: 1px solid var(--border-subtle, #333);
  flex-shrink: 0;
  overflow-x: auto;
}

.tab-btn {
  flex: 1;
  padding: 0.5rem 0.25rem;
  background: none;
  border: none;
  border-bottom: 2px solid transparent;
  color: var(--text-dimmer, #888);
  cursor: pointer;
  font-size: 0.8rem;
  white-space: nowrap;
  transition: all 0.2s;
}

.tab-btn:hover {
  color: #fff;
  background: rgba(255, 255, 255, 0.05);
}

.tab-btn.active {
  color: var(--color-gold, #ffd700);
  border-bottom-color: var(--color-gold, #ffd700);
}

/* 筛选条 */
.filter-bar {
  display: flex;
  gap: 4px;
  padding: 0.4rem 1rem;
  overflow-x: auto;
  flex-shrink: 0;
}

.filter-chip {
  padding: 2px 8px;
  border: 1px solid var(--border-strong, #555);
  background: var(--bg-card, #222);
  color: var(--text-dim, #aaa);
  border-radius: 12px;
  cursor: pointer;
  font-size: 0.7rem;
  white-space: nowrap;
  transition: all 0.2s;
}

.filter-chip.active {
  background: rgba(255, 215, 0, 0.15);
  color: var(--color-gold, #ffd700);
  border-color: var(--color-gold, #ffd700);
}

/* 奖励区域 */
.rewards-section {
  padding: 0.5rem 1rem;
  border-bottom: 1px solid var(--border-subtle, #333);
  flex-shrink: 0;
}

.rewards-title {
  font-size: 0.8rem;
  color: var(--text-dimmer, #888);
  margin-bottom: 0.4rem;
}

.rewards-list {
  display: flex;
  gap: 6px;
  overflow-x: auto;
  padding-bottom: 2px;
}

.reward-item {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px;
  border-radius: 6px;
  border: 1px solid var(--border-subtle, #333);
  background: var(--bg-card, #222);
  font-size: 0.7rem;
  white-space: nowrap;
  transition: all 0.2s;
  flex-shrink: 0;
}

.reward-item.claimable {
  border-color: var(--color-gold, #ffd700);
  background: rgba(255, 215, 0, 0.1);
  animation: pulse-glow 2s infinite;
}

.reward-item.claimed {
  opacity: 0.6;
  border-color: var(--border-success, #4caf50);
}

.reward-item.locked {
  opacity: 0.5;
}

.reward-threshold {
  color: var(--color-gold, #ffd700);
  font-weight: 600;
  font-size: 0.7rem;
}

.reward-info {
  display: flex;
  align-items: center;
  gap: 3px;
}

.reward-icon {
  font-size: 0.8rem;
}

.reward-text {
  color: var(--text-light, #ddd);
  font-size: 0.7rem;
}

.btn-claim {
  padding: 2px 8px;
  background: var(--color-gold, #ffd700);
  color: #000;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 0.7rem;
  font-weight: 600;
  transition: all 0.2s;
}

.btn-claim:hover {
  filter: brightness(1.2);
}

.claimed-badge {
  font-size: 0.8rem;
}

.locked-badge {
  color: var(--text-dimmer, #888);
  font-size: 0.65rem;
}

/* 条目列表 */
.codex-list {
  padding: 0.5rem 1rem;
  overflow-y: auto;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.codex-item {
  display: flex;
  gap: 0.6rem;
  padding: 0.5rem 0.6rem;
  background: rgba(255, 255, 255, 0.04);
  border-radius: 6px;
  transition: all 0.2s;
  border: 1px solid transparent;
}

.codex-item:hover {
  background: rgba(255, 255, 255, 0.08);
  border-color: var(--border-subtle, #333);
}

.codex-item.undiscovered {
  opacity: 0.4;
}

.item-icon {
  font-size: 1.2rem;
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.06);
  border-radius: 6px;
  flex-shrink: 0;
}

.item-info {
  flex: 1;
  min-width: 0;
}

.item-name {
  color: #fff;
  font-weight: 600;
  font-size: 0.85rem;
  margin-bottom: 2px;
}

.item-desc {
  color: var(--text-dimmer, #888);
  font-size: 0.75rem;
}

.item-details {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 4px;
}

.detail-tag {
  padding: 1px 6px;
  background: rgba(255, 215, 0, 0.08);
  border: 1px solid rgba(255, 215, 0, 0.2);
  border-radius: 3px;
  color: var(--color-gold, #ffd700);
  font-size: 0.65rem;
}

.empty-state {
  text-align: center;
  color: var(--text-dimmest, #666);
  padding: 2rem 0;
  font-size: 0.85rem;
}

@keyframes pulse-glow {
  0%, 100% { box-shadow: 0 0 0 0 rgba(255, 215, 0, 0); }
  50% { box-shadow: 0 0 6px 1px rgba(255, 215, 0, 0.3); }
}

/* 移动端适配 */
@media (max-width: 480px) {
  .codex-panel {
    width: 95%;
    max-height: 90vh;
    border-radius: 8px;
  }

  .codex-tabs {
    overflow-x: auto;
  }

  .tab-btn {
    font-size: 0.7rem;
    padding: 0.4rem 0.2rem;
  }

  .rewards-list {
    gap: 4px;
  }

  .reward-item {
    padding: 3px 6px;
    font-size: 0.65rem;
  }
}
</style>
