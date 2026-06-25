<template>
  <div class="endless-growth-panel">
    <h3>无限成长</h3>

    <!-- 天赋点信息 -->
    <div class="talent-points">
      <span>天赋点：{{ points.available }} / {{ points.total }}</span>
      <span>已使用：{{ points.spent }}</span>
    </div>

    <!-- 天赋树 -->
    <div class="talent-trees">
      <div v-for="branch in branches" :key="branch.id" class="talent-branch">
        <h4 class="branch-title">{{ branch.name }}</h4>
        <div class="branch-nodes">
          <div
            v-for="node in getBranchNodes(branch.id)"
            :key="node.id"
            class="talent-node"
            :class="{ unlocked: node.level > 0, maxed: node.level >= node.maxLevel, available: node.canUpgrade }"
            @click="node.canUpgrade && $emit('upgradeTalent', node.id)"
          >
            <div class="node-name">{{ node.name }}</div>
            <div class="node-level">{{ node.level }}/{{ node.maxLevel }}</div>
            <div class="node-effect">{{ node.description.replace('{value}', String(node.level * node.effectPerLevel)) }}</div>
            <div v-if="node.canUpgrade" class="node-cost">消耗 {{ node.cost }} 点</div>
          </div>
        </div>
      </div>
    </div>

    <!-- 天赋效果汇总 -->
    <div class="talent-effects">
      <h4>天赋效果</h4>
      <div class="effect-list">
        <div v-for="(value, type) in talentEffects" :key="type" class="effect-item">
          <span class="effect-name">{{ getEffectName(String(type)) }}</span>
          <span class="effect-value">+{{ value }}%</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">

interface TalentNode {
  id: string;
  name: string;
  description: string;
  branch: string;
  maxLevel: number;
  costPerLevel: number;
  effectPerLevel: number;
  effectType: string;
  level: number;
  canUpgrade: boolean;
  cost: number;
}

const props = defineProps<{
  talentNodes: TalentNode[];
  talentEffects: Record<string, number>;
  points: { total: number; spent: number; available: number };
}>();

defineEmits<{
  upgradeTalent: [talentId: string];
}>();

const branches = [
  { id: 'attack', name: '攻击树' },
  { id: 'defense', name: '防御树' },
  { id: 'support', name: '辅助树' },
];

function getBranchNodes(branchId: string): TalentNode[] {
  return props.talentNodes.filter(n => n.branch === branchId);
}

const EFFECT_NAMES: Record<string, string> = {
  attackPct: '攻击',
  critRate: '暴击率',
  critDmg: '暴击伤害',
  penetration: '穿透',
  allAttack: '全攻击',
  defensePct: '防御',
  hpPct: '生命',
  dodge: '闪避',
  allDefense: '全防御',
  gatherSpeed: '采集速度',
  prodSpeed: '生产速度',
  starYuanGain: '星元获取',
  dropRate: '掉落率',
  allSupport: '全辅助',
};

function getEffectName(type: string): string {
  return EFFECT_NAMES[type] ?? type;
}
</script>

<style scoped>
.endless-growth-panel {
  padding: 12px;
}

.talent-points {
  display: flex;
  gap: 16px;
  margin-bottom: 16px;
  padding: 8px;
  background: var(--bg-body);
  border-radius: 6px;
  font-size: 13px;
}

.talent-trees {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.talent-branch {
  padding: 12px;
  background: var(--bg-body);
  border-radius: 8px;
}

.branch-title {
  margin: 0 0 10px;
  color: var(--color-gold);
  font-size: 14px;
}

.branch-nodes {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.talent-node {
  width: 140px;
  padding: 8px;
  background: var(--bg-card);
  border: 1px solid var(--border-strong);
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s;
}

.talent-node.unlocked {
  border-color: var(--border-success);
  background: var(--bg-success);
}

.talent-node.maxed {
  border-color: var(--color-gold);
  background: var(--bg-warning);
}

.talent-node.available {
  border-color: var(--color-success-light);
  cursor: pointer;
}

.talent-node.available:hover {
  background: var(--bg-success-strong);
}

.node-name {
  font-weight: bold;
  color: var(--text-highlight);
  font-size: 12px;
}

.node-level {
  color: var(--text-dim);
  font-size: 11px;
  margin-top: 2px;
}

.node-effect {
  color: var(--color-success-light);
  font-size: 10px;
  margin-top: 4px;
}

.node-cost {
  color: var(--color-gold);
  font-size: 10px;
  margin-top: 4px;
}

.talent-effects {
  margin-top: 16px;
  padding: 12px;
  background: var(--bg-success);
  border-radius: 8px;
}

.talent-effects h4 {
  margin: 0 0 8px;
  color: var(--color-gold);
}

.effect-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.effect-item {
  padding: 4px 8px;
  background: var(--bg-success-strong);
  border-radius: 4px;
  font-size: 11px;
}

.effect-name {
  color: var(--text-dim);
}

.effect-value {
  color: var(--color-success-light);
  margin-left: 4px;
}
</style>
