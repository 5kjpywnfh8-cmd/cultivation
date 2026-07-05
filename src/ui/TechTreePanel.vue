<script setup lang="ts">
/**
 * 科技树 UI 面板
 *
 * 树状图可视化，节点颜色标识（已解锁/可解锁/锁定），点击节点显示详情和研发按钮。
 */
import { computed } from 'vue';
import type { PlayerState } from '../core/GameState';
import type { TechTreeSystem } from '../systems/TechTreeSystem';

const props = defineProps<{
  state: PlayerState;
  techTreeSystem: TechTreeSystem;
}>();

const emit = defineEmits<{
  unlock: [nodeId: string];
}>();

const researchPoints = computed(() => Math.floor(props.state.techTree.researchPoints));
const researchRate = computed(() => props.techTreeSystem.getResearchRate());
const stationLevel = computed(() => props.state.techTree.researchStationLevel);

const nodes = computed(() => props.techTreeSystem.getTechNodes());

const branches = [
  { id: 'gather', name: '🌿 采集', color: '#4caf50' },
  { id: 'produce', name: '🏭 生产', color: '#ff9800' },
  { id: 'explore', name: '🚀 探索', color: '#2196f3' },
  { id: 'combat', name: '⚔ 战斗', color: '#f44336' },
  { id: 'building', name: '🏗 建筑', color: '#9e9e9e' },
  { id: 'economy', name: '💰 经济', color: '#ffc107' },
  { id: 'linkage', name: '🔗 联动', color: '#e040fb' },
];

function getBranchNodes(branchId: string) {
  return nodes.value.filter(n => n.branch === branchId).sort((a, b) => a.tier - b.tier);
}

function getNodeClass(node: { researched: boolean; canUnlock: boolean }) {
  if (node.researched) return 'node-researched';
  if (node.canUnlock) return 'node-available';
  return 'node-locked';
}
</script>

<template>
  <div class="panel tech-panel">
    <h2>🔬 科技树</h2>

    <!-- 研究台状态 -->
    <div class="research-bar">
      <div class="research-info">
        <span>研究台 Lv.{{ stationLevel }}</span>
        <span class="research-rate">+{{ researchRate.toFixed(1) }} 点/秒</span>
      </div>
      <div class="research-points">
        研究点：<strong>{{ researchPoints }}</strong>
      </div>
    </div>

    <!-- 三列科技树 -->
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
            <div class="node-cost">{{ node.cost }} 点</div>
            <button
              v-if="node.canUnlock"
              class="btn btn-research"
              @click="emit('unlock', node.id)"
            >
              研发
            </button>
            <div v-else-if="node.researched" class="node-done">✓ 已研发</div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tech-panel { padding: 16px; }
.research-bar { display: flex; justify-content: space-between; align-items: center; background: var(--bg-body); padding: 12px 16px; border-radius: 8px; margin-bottom: 16px; }
.research-info { display: flex; flex-direction: column; gap: 4px; }
.research-rate { font-size: 13px; color: var(--color-success); }
.research-points { font-size: 15px; }
.research-points strong { color: var(--color-gold-warm); }
.tree-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; }
.branch-column { background: var(--bg-body); border-radius: 8px; overflow: hidden; }
.branch-header { padding: 10px 16px; font-weight: 600; border-bottom: 3px solid; text-align: center; }
.branch-nodes { padding: 12px; display: flex; flex-direction: column; gap: 10px; }
.tech-node { background: var(--bg-card-alt); border: 1px solid var(--border-subtle); border-radius: 6px; padding: 10px; text-align: center; }
.node-researched { border-color: var(--color-success); opacity: 0.8; }
.node-available { border-color: var(--color-gold-warm); box-shadow: 0 0 8px rgba(240, 192, 64, 0.3); }
.node-locked { opacity: 0.5; }
.node-tier { font-size: 11px; color: var(--text-dimmer); margin-bottom: 4px; }
.node-name { font-size: 14px; font-weight: 500; margin-bottom: 4px; }
.node-cost { font-size: 12px; color: var(--text-dim); margin-bottom: 8px; }
.btn { padding: 4px 12px; border: none; border-radius: 4px; cursor: pointer; font-size: 12px; }
.btn-research { background: var(--color-gold-warm); color: var(--bg-body); font-weight: 600; }
.btn-research:hover { background: var(--color-gold-hover); }
.node-done { font-size: 12px; color: var(--color-success); }

@media (max-width: 768px) {
  .tree-grid { grid-template-columns: 1fr; }
}
</style>
