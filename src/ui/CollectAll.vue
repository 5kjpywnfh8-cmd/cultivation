<script setup lang="ts">
/**
 * 一键收取组件
 *
 * 汇总显示各星球建筑暂存资源、灵田待收获、矿机产出，
 * 一键完成所有收取。入口按钮显示在顶栏，带数量角标。
 */
import { computed, ref } from 'vue';
import type { PlayerState } from '../core/GameState';
import type { FarmSystem } from '../systems/FarmSystem';

const props = defineProps<{
  state: PlayerState;
  farmSystem: FarmSystem;
}>();

const emit = defineEmits<{
  collectAll: [];
}>();

/** 面板展开状态 */
const isOpen = ref(false);

/** 计算当前可收取总量（按资源 ID 汇总） */
const collectibles = computed(() => {
  const result: Record<string, { id: string; name: string; buildingAmount: number; farmAmount: number; planetId: string }[]> = {};

  for (const [planetId, planet] of Object.entries(props.state.planets)) {
    if (!planet.unlocked) continue;

    // 灵田待收获：已播种且已成熟的
    for (const plot of planet.farmPlots ?? []) {
      if (!plot.seedId) continue;
      if (Date.now() < plot.harvestAt) continue;
      const seedConfig = props.farmSystem.getSeedConfigs().find(s => s.id === plot.seedId);
      if (!seedConfig) continue;
      const key = seedConfig.output.id;
      if (!result[key]) result[key] = [];
      const entry = result[key]!.find(r => r.planetId === planetId);
      if (entry) {
        entry.farmAmount += seedConfig.output.maxAmount;
      } else {
        result[key]!.push({ id: key, name: seedConfig.output.name, buildingAmount: 0, farmAmount: seedConfig.output.maxAmount, planetId });
      }
    }
  }

  return result;
});

/** 可收取总数（红点角标用） */
const totalCount = computed(() => {
  let count = 0;
  for (const items of Object.values(collectibles.value)) {
    for (const item of items) {
      if (item.buildingAmount > 0 || item.farmAmount > 0) count++;
    }
  }
  return count;
});

/** 格式化数量 */
function fmt(n: number): string {
  if (n >= 10000) return (n / 10000).toFixed(1) + '万';
  return String(n);
}

function handleCollectAll() {
  emit('collectAll');
  isOpen.value = false;
}
</script>

<template>
  <!-- 顶栏入口按钮 -->
  <button
    class="btn-collect-all-entry"
    :class="{ 'has-items': totalCount > 0 }"
    :disabled="totalCount === 0"
    :title="totalCount > 0 ? `可收取 ${totalCount} 项资源` : '无可收取资源'"
    @click="isOpen = !isOpen"
  >
    📦
    <span v-if="totalCount > 0" class="badge">{{ totalCount > 99 ? '99+' : totalCount }}</span>
  </button>

  <!-- 收取面板 -->
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="isOpen" class="collect-overlay" @click.self="isOpen = false">
        <div class="collect-panel">
          <div class="collect-header">
            <h3>📦 一键收取</h3>
            <button class="btn-close" @click="isOpen = false">✕</button>
          </div>

          <div v-if="totalCount === 0" class="empty-state">
            <span class="empty-icon">✅</span>
            <p>所有资源已收取</p>
          </div>

          <div v-else class="collect-body">
            <div
              v-for="(items, resId) in collectibles"
              :key="resId"
              class="collect-group"
            >
              <div class="group-header">
                <span class="group-name">{{ items[0]?.name ?? resId }}</span>
              </div>
              <div class="group-items">
                <div
                  v-for="item in items"
                  :key="item.planetId + resId"
                  class="collect-item"
                >
                  <span class="item-source">{{ item.planetId }}</span>
                  <div class="item-details">
                    <span v-if="item.buildingAmount > 0" class="item-tag building">
                      建筑 ×{{ fmt(item.buildingAmount) }}
                    </span>
                    <span v-if="item.farmAmount > 0" class="item-tag farm">
                      灵田 ×{{ fmt(item.farmAmount) }}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div v-if="totalCount > 0" class="collect-footer">
            <button class="btn-collect-all" @click="handleCollectAll">
              收取全部（{{ totalCount }} 项）
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.btn-collect-all-entry {
  position: relative;
  background: var(--btn-bg, #333);
  border: 1px solid var(--btn-border, #555);
  color: var(--text, #eee);
  padding: 4px 8px;
  border-radius: 6px;
  cursor: pointer;
  font-size: 16px;
  line-height: 1;
  transition: background 0.2s;
}
.btn-collect-all-entry:hover:not(:disabled) {
  background: var(--btn-hover-bg, #555);
}
.btn-collect-all-entry:disabled {
  opacity: 0.4;
  cursor: default;
}
.btn-collect-all-entry.has-items {
  border-color: var(--accent, #e8b84b);
}

.badge {
  position: absolute;
  top: -6px;
  right: -6px;
  min-width: 18px;
  height: 18px;
  padding: 0 4px;
  background: #e74c3c;
  color: #fff;
  border-radius: 9px;
  font-size: 11px;
  font-weight: bold;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}

/* 遮罩 */
.collect-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
}

/* 面板 */
.collect-panel {
  background: var(--panel-bg, #1a1a2e);
  border: 1px solid var(--panel-border, #333);
  border-radius: 12px;
  width: 420px;
  max-width: 90vw;
  max-height: 80vh;
  display: flex;
  flex-direction: column;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
}

.collect-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 20px;
  border-bottom: 1px solid var(--panel-border, #333);
}
.collect-header h3 {
  margin: 0;
  font-size: 16px;
}

.btn-close {
  background: none;
  border: none;
  color: var(--text-muted, #999);
  font-size: 18px;
  cursor: pointer;
  padding: 4px;
  line-height: 1;
}
.btn-close:hover {
  color: var(--text, #eee);
}

.empty-state {
  padding: 40px 20px;
  text-align: center;
  color: var(--text-muted, #999);
}
.empty-icon {
  font-size: 32px;
  display: block;
  margin-bottom: 8px;
}

.collect-body {
  flex: 1;
  overflow-y: auto;
  padding: 12px 20px;
}

.collect-group {
  margin-bottom: 12px;
}
.group-header {
  font-size: 13px;
  font-weight: 600;
  color: var(--text, #eee);
  margin-bottom: 6px;
  padding-bottom: 4px;
  border-bottom: 1px solid var(--divider, #333);
}
.group-name {
  text-transform: capitalize;
}

.collect-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 6px 8px;
  background: var(--item-bg, rgba(255,255,255,0.04));
  border-radius: 6px;
  margin-bottom: 4px;
}
.item-source {
  font-size: 12px;
  color: var(--text-muted, #999);
  width: 80px;
  flex-shrink: 0;
  text-transform: capitalize;
}
.item-details {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.item-tag {
  font-size: 12px;
  padding: 2px 6px;
  border-radius: 4px;
}
.item-tag.building {
  background: rgba(52, 152, 219, 0.2);
  color: #3498db;
}
.item-tag.farm {
  background: rgba(46, 204, 113, 0.2);
  color: #2ecc71;
}

.collect-footer {
  padding: 12px 20px;
  border-top: 1px solid var(--panel-border, #333);
}

.btn-collect-all {
  width: 100%;
  padding: 10px;
  background: var(--accent, #e8b84b);
  color: #1a1a2e;
  border: none;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: opacity 0.2s;
}
.btn-collect-all:hover {
  opacity: 0.85;
}

/* 过渡动画 */
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
