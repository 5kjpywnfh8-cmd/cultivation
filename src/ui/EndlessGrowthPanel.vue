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
  background: #1a1a2a;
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
  background: #1a1a2a;
  border-radius: 8px;
}

.branch-title {
  margin: 0 0 10px;
  color: #ffcc00;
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
  background: #222;
  border: 1px solid #444;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s;
}

.talent-node.unlocked {
  border-color: #4a6a4a;
  background: #1a2a1a;
}

.talent-node.maxed {
  border-color: #ffcc00;
  background: #2a2a1a;
}

.talent-node.available {
  border-color: #80ff80;
  cursor: pointer;
}

.talent-node.available:hover {
  background: #2a4a2a;
}

.node-name {
  font-weight: bold;
  color: #e0e0ff;
  font-size: 12px;
}

.node-level {
  color: #aaa;
  font-size: 11px;
  margin-top: 2px;
}

.node-effect {
  color: #80ff80;
  font-size: 10px;
  margin-top: 4px;
}

.node-cost {
  color: #ffcc00;
  font-size: 10px;
  margin-top: 4px;
}

.talent-effects {
  margin-top: 16px;
  padding: 12px;
  background: #1a2a1a;
  border-radius: 8px;
}

.talent-effects h4 {
  margin: 0 0 8px;
  color: #ffcc00;
}

.effect-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.effect-item {
  padding: 4px 8px;
  background: #2a4a2a;
  border-radius: 4px;
  font-size: 11px;
}

.effect-name {
  color: #aaa;
}

.effect-value {
  color: #80ff80;
  margin-left: 4px;
}
</style>
