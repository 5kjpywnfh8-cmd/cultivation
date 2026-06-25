<template>
  <div class="set-bonus-panel">
    <h3>套装效果</h3>

    <!-- 当前套装 -->
    <div v-if="activeBonuses.length > 0" class="active-sets">
      <div v-for="set in activeBonuses" :key="set.setId" class="set-item">
        <div class="set-header">
          <span class="set-name">{{ set.name }}</span>
          <span class="set-pieces">{{ set.pieces }}/6件</span>
        </div>
        <div class="set-effects">
          <div
            v-for="(value, stat) in set.bonus"
            :key="stat"
            class="effect-item"
            :class="{ active: true }"
          >
            <span class="effect-name">{{ getStatName(String(stat)) }}</span>
            <span class="effect-value">+{{ formatPercent(Number(value)) }}</span>
          </div>
        </div>
      </div>
    </div>

    <div v-else class="empty-state">
      暂无激活的套装效果
    </div>

    <!-- 套装图鉴 -->
    <div class="set-codex">
      <h4>套装图鉴</h4>
      <div class="set-list">
        <div v-for="set in allSets" :key="set.id" class="set-preview">
          <div class="set-name">{{ set.name }}</div>
          <div class="set-bonuses">
            <div class="bonus-item">
              <span class="bonus-label">2件：</span>
              <span class="bonus-effect">{{ formatBonus(set.pieces[2] ?? {}) }}</span>
            </div>
            <div class="bonus-item">
              <span class="bonus-label">4件：</span>
              <span class="bonus-effect">{{ formatBonus(set.pieces[4] ?? {}) }}</span>
            </div>
            <div class="bonus-item">
              <span class="bonus-label">6件：</span>
              <span class="bonus-effect">{{ formatBonus(set.pieces[6] ?? {}) }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
interface SetBonus {
  setId: string;
  name: string;
  pieces: number;
  bonus: Record<string, number>;
}

interface SetConfig {
  id: string;
  name: string;
  pieces: Record<number, Record<string, number>>;
}

defineProps<{
  activeBonuses: SetBonus[];
  allSets: SetConfig[];
}>();

const STAT_NAMES: Record<string, string> = {
  atkPct: '攻击',
  defPct: '防御',
  hpPct: '生命',
  critRate: '暴击率',
  critDmg: '暴击伤害',
  penetration: '穿透',
  dodge: '闪避',
  dmgReduction: '减伤',
  allStatsPct: '全属性',
  starYuanGain: '星元获取',
  gatherSpeed: '采集速度',
  prodSpeed: '生产速度',
  cdr: '冷却缩减',
  skillDmg: '技能伤害',
  thunderDmg: '雷电伤害',
  undeadDmg: '亡灵伤害',
};

function getStatName(stat: string): string {
  return STAT_NAMES[stat] ?? stat;
}

function formatPercent(value: number): string {
  return (value * 100).toFixed(0) + '%';
}

function formatBonus(bonus: Record<string, number>): string {
  return Object.entries(bonus)
    .map(([stat, value]) => `${getStatName(stat)}+${formatPercent(value)}`)
    .join(' ');
}
</script>

<style scoped>
.set-bonus-panel {
  padding: 12px;
}

.active-sets {
  margin-bottom: 16px;
}

.set-item {
  padding: 10px;
  margin-bottom: 8px;
  background: var(--bg-success);
  border: 1px solid var(--border-success);
  border-radius: 6px;
}

.set-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 6px;
}

.set-name {
  font-weight: bold;
  color: var(--color-success-light);
  font-size: 14px;
}

.set-pieces {
  color: var(--text-dim);
  font-size: 12px;
}

.set-effects {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.effect-item {
  padding: 2px 6px;
  background: var(--bg-success-strong);
  border-radius: 3px;
  font-size: 11px;
}

.effect-name {
  color: var(--text-dim);
}

.effect-value {
  color: var(--color-success-light);
  margin-left: 4px;
}

.set-codex {
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px solid var(--border-subtle);
}

.set-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.set-preview {
  padding: 8px;
  background: var(--bg-body);
  border: 1px solid var(--border-subtle);
  border-radius: 4px;
}

.set-preview .set-name {
  font-weight: bold;
  color: var(--text-highlight);
  font-size: 13px;
  margin-bottom: 4px;
}

.bonus-item {
  font-size: 11px;
  margin-top: 2px;
}

.bonus-label {
  color: var(--text-dimmer);
}

.bonus-effect {
  color: var(--text-dim);
}

.empty-state {
  text-align: center;
  color: var(--text-dimmest);
  padding: 20px;
}
</style>
