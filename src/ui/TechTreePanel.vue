<script setup lang="ts">
import { computed } from 'vue';
import type { PlayerState, ResearchCrystalType } from '../core/GameState';
import type { TechNodeView } from '../systems/TechTreeSystem';
import type { TechTreeSystem } from '../systems/TechTreeSystem';

const props = defineProps<{
  state: PlayerState;
  techTreeSystem: TechTreeSystem;
}>();

const emit = defineEmits<{
  unlock: [nodeId: string];
}>();

const stationLevel = computed(() => props.state.techTree.researchStationLevel);
const stationStatus = computed(() => props.techTreeSystem.getResearchStationStatus());
const speedMultiplier = computed(() => props.techTreeSystem.getResearchSpeedMultiplier());
const legacyResearchPoints = computed(() => Math.floor(props.state.techTree.legacyResearchPoints));
const crystalResources = computed(() => props.techTreeSystem.getCrystalResources());
const nodes = computed(() => props.techTreeSystem.getTechNodes());

const branches = [
  { id: 'gather', name: '采集', color: '#4caf50' },
  { id: 'production', name: '生产', color: '#ff9800' },
  { id: 'exploration', name: '探索', color: '#2196f3' },
  { id: 'combat', name: '战斗', color: '#f44336' },
  { id: 'building', name: '建筑', color: '#9e9e9e' },
  { id: 'economy', name: '经济', color: '#ffc107' },
  { id: 'linkage', name: '联动', color: '#e040fb' },
  { id: 'infinite', name: '无限', color: '#64ffda' },
];

function getBranchNodes(branchId: string) {
  return nodes.value.filter(n => n.branch === branchId).sort((a, b) => a.tier - b.tier);
}

function getNodeClass(node: TechNodeView) {
  if (node.researched) return 'node-researched';
  if (node.canUnlock) return 'node-available';
  return 'node-locked';
}

function produceCrystal(type: ResearchCrystalType) {
  props.techTreeSystem.produceCrystal(type);
}
</script>

<template>
  <div class="panel tech-panel">
    <h2>科技树</h2>

    <div v-if="!stationStatus.available" class="tech-locked">
      <div class="locked-title">科技树未接入研究台</div>
      <div class="locked-desc">{{ stationStatus.reason }}</div>
    </div>

    <template v-else>
      <div class="research-bar">
        <div class="research-info">
          <span>研究台 Lv.{{ stationLevel }}</span>
          <span class="research-rate">灵晶制造速度 ×{{ speedMultiplier.toFixed(1) }}</span>
        </div>
        <div v-if="legacyResearchPoints > 0" class="legacy-points">
          旧研究点：{{ legacyResearchPoints }}
        </div>
      </div>

      <div class="crystal-grid">
        <div v-for="crystal in crystalResources" :key="crystal.type" class="crystal-card">
          <div class="crystal-main">
            <span class="crystal-name">{{ crystal.label }}</span>
            <strong>{{ crystal.amount }}</strong>
          </div>
          <div class="crystal-recipe">{{ crystal.recipeText }}</div>
          <button
            class="btn btn-produce"
            :disabled="!crystal.canProduce"
            :title="crystal.unlocked ? crystal.recipeText : crystal.unlockText"
            @click="produceCrystal(crystal.type)"
          >
            制造
          </button>
        </div>
      </div>

      <div class="tree-grid">
        <div v-for="branch in branches" :key="branch.id" class="branch-column">
          <div class="branch-header" :style="{ borderColor: branch.color }">
            {{ branch.name }}
          </div>
          <div class="branch-nodes">
            <div
              v-for="node in getBranchNodes(branch.id)"
              :key="node.id"
              class="tech-node"
              :class="getNodeClass(node)"
            >
              <div class="node-tier">T{{ node.tier }}</div>
              <div class="node-name">{{ node.name }}</div>
              <div v-if="node.repeatable && node.level > 0" class="node-level">Lv.{{ node.level }}</div>
              <div class="node-cost">{{ node.costText }}</div>
              <button
                v-if="node.canUnlock"
                class="btn btn-research"
                @click="emit('unlock', node.id)"
              >
                {{ node.repeatable ? '继续研究' : '研究' }}
              </button>
              <div v-else-if="node.researched" class="node-done">已研究</div>
            </div>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.tech-panel {
  padding: 16px;
}

.research-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  background: var(--bg-body);
  padding: 12px 16px;
  border-radius: 8px;
  margin-bottom: 16px;
}

.tech-locked {
  background: var(--bg-body);
  border: 1px solid var(--border-subtle);
  border-radius: 8px;
  padding: 18px;
  display: grid;
  gap: 8px;
}

.locked-title {
  font-weight: 600;
  color: var(--color-gold-warm);
}

.locked-desc {
  color: var(--text-dim);
  font-size: 13px;
}

.research-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.research-rate,
.legacy-points {
  font-size: 13px;
  color: var(--text-dim);
}

.crystal-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 16px;
}

.crystal-card {
  background: var(--bg-body);
  border: 1px solid var(--border-subtle);
  border-radius: 6px;
  padding: 10px;
  display: grid;
  gap: 8px;
  min-width: 0;
}

.crystal-main {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  align-items: center;
}

.crystal-name {
  font-weight: 600;
}

.crystal-main strong {
  color: var(--color-gold-warm);
}

.crystal-recipe {
  color: var(--text-dim);
  font-size: 12px;
  min-height: 32px;
  line-height: 1.4;
}

.tree-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
}

.branch-column {
  background: var(--bg-body);
  border-radius: 8px;
  overflow: hidden;
}

.branch-header {
  padding: 10px 16px;
  font-weight: 600;
  border-bottom: 3px solid;
  text-align: center;
}

.branch-nodes {
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.tech-node {
  background: var(--bg-card-alt);
  border: 1px solid var(--border-subtle);
  border-radius: 6px;
  padding: 10px;
  text-align: center;
}

.node-researched {
  border-color: var(--color-success);
  opacity: 0.8;
}

.node-available {
  border-color: var(--color-gold-warm);
  box-shadow: 0 0 8px rgba(240, 192, 64, 0.3);
}

.node-locked {
  opacity: 0.55;
}

.node-tier {
  font-size: 11px;
  color: var(--text-dimmer);
  margin-bottom: 4px;
}

.node-name {
  font-size: 14px;
  font-weight: 500;
  margin-bottom: 4px;
}

.node-cost {
  font-size: 12px;
  color: var(--text-dim);
  margin-bottom: 8px;
  line-height: 1.4;
}

.btn {
  padding: 5px 12px;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 12px;
}

.btn:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.btn-produce,
.btn-research {
  background: var(--color-gold-warm);
  color: var(--bg-body);
  font-weight: 600;
}

.btn-produce:not(:disabled):hover,
.btn-research:hover {
  background: var(--color-gold-hover);
}

.node-done {
  font-size: 12px;
  color: var(--color-success);
}

@media (max-width: 900px) {
  .crystal-grid,
  .tree-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .research-bar {
    align-items: flex-start;
    flex-direction: column;
  }

  .crystal-grid,
  .tree-grid {
    grid-template-columns: 1fr;
  }
}
</style>
