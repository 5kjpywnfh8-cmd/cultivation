<script setup lang="ts">
/**
 * 星球地图 UI
 *
 * 功能：
 * - 2D 格子地图（Canvas渲染）
 * - 格子颜色/图标标识类型
 * - 玩家位置高亮
 * - 迷雾效果（未探索格子灰色）
 * - 点击格子显示交互菜单
 * - 视野范围高亮
 */

import { ref, computed, onMounted, watch, nextTick } from 'vue';
import type { MapTile, TileType } from '../systems/MapSystem';

const props = defineProps<{
  tiles: MapTile[][];
  playerPos: { x: number; y: number } | null;
  visionRange: number;
  unlockedTeleports: Array<{ x: number; y: number }>;
  selectedPlanet: string;
  planetName: string;
  unlockedPlanets: string[];
  planetNames: Record<string, string>;
  adjacencyLines?: Array<{ from: { x: number; y: number }; to: { x: number; y: number }; desc: string; strength: number }>;
  buildingData?: Record<string, { hp: number; maxHp: number; storedResources: Record<string, number>; type: string; paused?: boolean; autoCollect?: boolean }>;
}>();

const emit = defineEmits<{
  (e: 'move', x: number, y: number): void;
  (e: 'collect', x: number, y: number): void;
  (e: 'destroy', x: number, y: number): void;
  (e: 'teleport', x: number, y: number): void;
  (e: 'build', x: number, y: number, buildingType: 'miner' | 'farm_building' | 'defense_tower'): void;
  (e: 'switchPlanet', planetId: string): void;
  (e: 'collectAll'): void;
  (e: 'demolish', x: number, y: number): void;
  (e: 'repair', x: number, y: number): void;
  (e: 'collectBuilding', x: number, y: number): void;
}>();

const showBuildMenu = ref(false);

const BUILDING_OPTIONS = [
  { type: 'miner' as const, icon: '⛏', name: '矿机', desc: '自动采集矿脉资源' },
  { type: 'farm_building' as const, icon: '🌾', name: '灵田设施', desc: '自动种植收获' },
  { type: 'defense_tower' as const, icon: '🏰', name: '防御塔', desc: '保护3x3区域' },
];

const canvasRef = ref<HTMLCanvasElement | null>(null);
const selectedTile = ref<{ x: number; y: number } | null>(null);
const tileSize = 40;

/** 格子类型颜色 */
const TILE_COLORS: Record<string, string> = {
  empty: '#2a3a4a',
  mine: '#8b7355',
  farm: '#4a7c59',
  nest: '#8b0000',
  building: '#4a6a8a',
  obstacle: '#555555',
  boss_territory: '#ff4444',
  teleport: '#ffd700',
};

/** 格子类型图标 */
const TILE_ICONS: Record<string, string> = {
  empty: '',
  mine: '⛏',
  farm: '🌾',
  nest: '👹',
  building: '🏗',
  obstacle: '🪨',
  boss_territory: '👑',
  teleport: '✨',
};

/** 格子类型名称 */
const TILE_NAMES: Record<string, string> = {
  empty: '空地',
  mine: '矿脉',
  farm: '灵田',
  nest: '野兽巢穴',
  building: '建筑',
  obstacle: '障碍物',
  boss_territory: 'Boss领地',
  teleport: '传送点',
};

const canvasWidth = computed(() => (props.tiles[0]?.length ?? 0) * tileSize);
const canvasHeight = computed(() => props.tiles.length * tileSize);

/** 绘制地图 */
function drawMap() {
  const canvas = canvasRef.value;
  if (!canvas) return;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const tiles = props.tiles;
  if (!tiles.length) return;

  for (let y = 0; y < tiles.length; y++) {
    const row = tiles[y];
    if (!row) continue;

    for (let x = 0; x < row.length; x++) {
      const tile = row[x];
      if (!tile) continue;

      const px = x * tileSize;
      const py = y * tileSize;

      // 绘制背景
      if (tile.status === 'hidden') {
        // 迷雾效果
        ctx.fillStyle = '#1a1a2e';
      } else {
        ctx.fillStyle = TILE_COLORS[tile.type] ?? '#2a3a4a';
      }

      ctx.fillRect(px, py, tileSize - 1, tileSize - 1);

      // 绘制视野范围高亮
      if (props.playerPos) {
        const dx = Math.abs(x - props.playerPos.x);
        const dy = Math.abs(y - props.playerPos.y);
        if (dx <= props.visionRange && dy <= props.visionRange) {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
          ctx.strokeRect(px + 1, py + 1, tileSize - 3, tileSize - 3);
        }
      }

      // 绘制图标
      if (tile.status !== 'hidden' && TILE_ICONS[tile.type]) {
        ctx.font = '20px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fff';
        ctx.fillText(TILE_ICONS[tile.type] ?? '', px + tileSize / 2, py + tileSize / 2);
      }

      // 绘制玩家位置
      if (props.playerPos && x === props.playerPos.x && y === props.playerPos.y) {
        ctx.fillStyle = '#00ff00';
        ctx.beginPath();
        ctx.arc(px + tileSize / 2, py + tileSize / 2, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // 绘制选中格子边框
      if (selectedTile.value && x === selectedTile.value.x && y === selectedTile.value.y) {
        ctx.strokeStyle = '#ffd700';
        ctx.lineWidth = 3;
        ctx.strokeRect(px, py, tileSize, tileSize);
      }

      // 绘制传送点标记
      if (props.unlockedTeleports.some(t => t.x === x && t.y === y)) {
        ctx.strokeStyle = '#ffd700';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.strokeRect(px + 2, py + 2, tileSize - 4, tileSize - 4);
        ctx.setLineDash([]);
      }

      // 绘制建筑HP条
      if (tile.buildingId && props.buildingData) {
        const bKey = `${props.selectedPlanet}:${x}:${y}`;
        const bData = props.buildingData[bKey];
        if (bData && bData.hp < bData.maxHp) {
          const barW = tileSize - 6;
          const barH = 3;
          const barX = px + 3;
          const barY = py + tileSize - 6;
          const ratio = bData.hp / bData.maxHp;
          ctx.fillStyle = '#333';
          ctx.fillRect(barX, barY, barW, barH);
          ctx.fillStyle = ratio > 0.5 ? '#4caf50' : ratio > 0.25 ? '#ff9800' : '#f44336';
          ctx.fillRect(barX, barY, barW * ratio, barH);
        }
        // 绘制暂存资源标记
        if (bData && Object.values(bData.storedResources).some(v => v > 0)) {
          ctx.fillStyle = '#64ffda';
          ctx.font = '10px Arial';
          ctx.textAlign = 'right';
          ctx.fillText('📦', px + tileSize - 2, py + 12);
        }
      }
    }
  }

  // 绘制相邻加成连线
  if (props.adjacencyLines && props.adjacencyLines.length > 0) {
    // 先绘制不相关连线（灰色，底层）
    for (const line of props.adjacencyLines) {
      if (line.strength > 1) continue;
      const fromPx = line.from.x * tileSize + tileSize / 2;
      const fromPy = line.from.y * tileSize + tileSize / 2;
      const toPx = line.to.x * tileSize + tileSize / 2;
      const toPy = line.to.y * tileSize + tileSize / 2;

      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(150, 150, 150, 0.25)';
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(fromPx, fromPy);
      ctx.lineTo(toPx, toPy);
      ctx.stroke();
    }
    // 再绘制相关加成连线（绿色，顶层）
    for (const line of props.adjacencyLines) {
      if (line.strength <= 1) continue;
      const fromPx = line.from.x * tileSize + tileSize / 2;
      const fromPy = line.from.y * tileSize + tileSize / 2;
      const toPx = line.to.x * tileSize + tileSize / 2;
      const toPy = line.to.y * tileSize + tileSize / 2;

      // 强度越高线越粗：strength 1.15→1.5px, 1.2→2px, 1.3→3px
      ctx.lineWidth = 1 + (line.strength - 1) * 10;
      ctx.setLineDash([]);
      // 发光效果
      ctx.strokeStyle = 'rgba(100, 255, 218, 0.15)';
      ctx.lineWidth += 4;
      ctx.beginPath();
      ctx.moveTo(fromPx, fromPy);
      ctx.lineTo(toPx, toPy);
      ctx.stroke();
      // 实线
      ctx.lineWidth = 1 + (line.strength - 1) * 10;
      ctx.strokeStyle = 'rgba(100, 255, 218, 0.7)';
      ctx.beginPath();
      ctx.moveTo(fromPx, fromPy);
      ctx.lineTo(toPx, toPy);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
}

/** 点击格子 */
function handleClick(event: MouseEvent) {
  const canvas = canvasRef.value;
  if (!canvas) return;

  const rect = canvas.getBoundingClientRect();
  const x = Math.floor((event.clientX - rect.left) / tileSize);
  const y = Math.floor((event.clientY - rect.top) / tileSize);

  if (x >= 0 && x < (props.tiles[0]?.length ?? 0) && y >= 0 && y < props.tiles.length) {
    selectedTile.value = { x, y };
    showBuildMenu.value = false;
  }
}

/** 移动到选中格子 */
function moveToSelected() {
  if (!selectedTile.value || !props.playerPos) return;

  const dx = Math.abs(selectedTile.value.x - props.playerPos.x);
  const dy = Math.abs(selectedTile.value.y - props.playerPos.y);

  if (dx + dy === 1) {
    emit('move', selectedTile.value.x, selectedTile.value.y);
  }
}

/** 采集选中格子 */
function collectSelected() {
  if (!selectedTile.value) return;
  emit('collect', selectedTile.value.x, selectedTile.value.y);
}

/** 破坏选中障碍物 */
function destroySelected() {
  if (!selectedTile.value) return;
  emit('destroy', selectedTile.value.x, selectedTile.value.y);
}

/** 传送到选中传送点 */
function teleportToSelected() {
  if (!selectedTile.value) return;
  emit('teleport', selectedTile.value.x, selectedTile.value.y);
}

/** 建筑类型名称 */
const BUILDING_NAMES: Record<string, string> = {
  miner: '矿机',
  farm_building: '灵田设施',
  defense_tower: '防御塔',
  teleport_pad: '传送阵',
};

/** 选中格子信息 */
const selectedTileInfo = computed(() => {
  if (!selectedTile.value) return null;

  const tile = props.tiles[selectedTile.value.y]?.[selectedTile.value.x];
  if (!tile) return null;

  const isAdjacent = props.playerPos
    ? Math.abs(selectedTile.value.x - props.playerPos.x) + Math.abs(selectedTile.value.y - props.playerPos.y) === 1
    : false;

  const isTeleport = props.unlockedTeleports.some(
    t => t.x === selectedTile.value!.x && t.y === selectedTile.value!.y
  );

  // 建筑数据
  const bKey = `${props.selectedPlanet}:${selectedTile.value.x}:${selectedTile.value.y}`;
  const building = props.buildingData?.[bKey] ?? null;

  // 相邻加成信息
  const adjacencyBonuses: Array<{ desc: string; strength: number }> = [];
  if (tile.buildingId && props.adjacencyLines) {
    for (const line of props.adjacencyLines) {
      const isFrom = line.from.x === selectedTile.value.x && line.from.y === selectedTile.value.y;
      const isTo = line.to.x === selectedTile.value.x && line.to.y === selectedTile.value.y;
      if ((isFrom || isTo) && line.strength > 1) {
        adjacencyBonuses.push({ desc: line.desc, strength: line.strength });
      }
    }
  }

  return {
    tile,
    isAdjacent,
    isTeleport,
    isPlayerHere: props.playerPos?.x === selectedTile.value.x && props.playerPos?.y === selectedTile.value.y,
    building,
    buildingName: tile.buildingId ? (BUILDING_NAMES[tile.buildingId] ?? tile.buildingId) : null,
    adjacencyBonuses,
  };
});

// 监听变化重绘
watch(() => props.tiles, () => nextTick(drawMap), { deep: true });
watch(() => props.playerPos, () => nextTick(drawMap), { deep: true });
watch(() => props.unlockedTeleports, () => nextTick(drawMap), { deep: true });
watch(() => props.visionRange, () => nextTick(drawMap));
watch(() => props.adjacencyLines, () => nextTick(drawMap), { deep: true });
watch(selectedTile, () => nextTick(drawMap));

onMounted(() => {
  drawMap();
});
</script>

<template>
  <div class="map-panel">
    <div class="map-header">
      <div class="planet-selector">
        <button
          v-for="pid in unlockedPlanets"
          :key="pid"
          class="planet-tab"
          :class="{ active: pid === selectedPlanet }"
          @click="emit('switchPlanet', pid)"
        >
          {{ planetNames[pid] ?? pid }}
        </button>
      </div>
      <button class="btn-collect-all" @click="emit('collectAll')" title="收取所有建筑资源">
        📦 一键收取
      </button>
    </div>

    <div class="map-content">
      <canvas
        ref="canvasRef"
        :width="canvasWidth"
        :height="canvasHeight"
        class="map-canvas"
        @click="handleClick"
      />

      <!-- 格子信息面板 -->
      <div v-if="selectedTileInfo" class="tile-info">
        <div class="tile-header">
          <span class="tile-icon">{{ TILE_ICONS[selectedTileInfo.tile.type] }}</span>
          <span class="tile-name">{{ TILE_NAMES[selectedTileInfo.tile.type] }}</span>
          <span class="tile-pos">({{ selectedTile?.x }}, {{ selectedTile?.y }})</span>
        </div>

        <div v-if="selectedTileInfo.tile.status === 'hidden'" class="tile-status">
          🔒 未探索
        </div>

        <div v-else class="tile-details">
          <div v-if="selectedTileInfo.tile.resourceId" class="tile-resource">
            资源: {{ selectedTileInfo.tile.resourceAmount ?? 0 }}
          </div>

          <div v-if="selectedTileInfo.tile.cooldownEndsAt && Date.now() < selectedTileInfo.tile.cooldownEndsAt" class="tile-cooldown">
            ⏳ 冷却中
          </div>

          <div class="tile-actions">
            <button
              v-if="selectedTileInfo.isAdjacent && selectedTileInfo.tile.type !== 'obstacle'"
              class="btn btn-move"
              @click="moveToSelected"
            >
              移动
            </button>

            <button
              v-if="selectedTileInfo.isAdjacent && (selectedTileInfo.tile.type === 'mine' || selectedTileInfo.tile.type === 'farm' || selectedTileInfo.tile.type === 'nest')"
              class="btn btn-collect"
              @click="collectSelected"
            >
              {{ selectedTileInfo.tile.type === 'nest' ? '清剿' : '采集' }}
            </button>

            <button
              v-if="selectedTileInfo.isAdjacent && selectedTileInfo.tile.type === 'obstacle'"
              class="btn btn-destroy"
              @click="destroySelected"
            >
              破坏
            </button>

            <div
              v-if="selectedTileInfo.isAdjacent && (selectedTileInfo.tile.type === 'empty' || selectedTileInfo.tile.type === 'mine' || selectedTileInfo.tile.type === 'farm') && !selectedTileInfo.tile.buildingId"
              class="build-section"
            >
              <button
                class="btn btn-build"
                @click="showBuildMenu = !showBuildMenu"
              >
                建造设施 ▾
              </button>
              <div v-if="showBuildMenu" class="build-menu">
                <button
                  v-for="opt in BUILDING_OPTIONS"
                  :key="opt.type"
                  class="build-option"
                  @click="emit('build', selectedTile!.x, selectedTile!.y, opt.type); showBuildMenu = false"
                >
                  <span class="build-opt-icon">{{ opt.icon }}</span>
                  <span class="build-opt-name">{{ opt.name }}</span>
                  <span class="build-opt-desc">{{ opt.desc }}</span>
                </button>
              </div>
            </div>

            <div v-if="selectedTileInfo.tile.buildingId" class="building-info">
              <div class="building-header">
                <span>🏗 {{ selectedTileInfo.buildingName }}</span>
                <span v-if="selectedTileInfo.building" class="building-hp" :class="{ damaged: selectedTileInfo.building.hp < selectedTileInfo.building.maxHp }">
                  ❤️ {{ selectedTileInfo.building.hp }}/{{ selectedTileInfo.building.maxHp }}
                </span>
              </div>
              <div v-if="selectedTileInfo.building && Object.values(selectedTileInfo.building.storedResources).some(v => v > 0)" class="building-storage">
                暂存:
                <span v-for="(amount, resId) in selectedTileInfo.building.storedResources" :key="resId">
                  <template v-if="amount > 0">{{ resId }} ×{{ amount }} </template>
                </span>
              </div>
              <div v-if="selectedTileInfo.adjacencyBonuses.length > 0" class="adjacency-bonus-list">
                <div v-for="(bonus, idx) in selectedTileInfo.adjacencyBonuses" :key="idx" class="adjacency-bonus-item">
                  <span class="adjacency-bonus-icon">🔗</span>
                  <span class="adjacency-bonus-desc">{{ bonus.desc }}</span>
                  <span class="adjacency-bonus-value">+{{ Math.round((bonus.strength - 1) * 100) }}%</span>
                </div>
              </div>
              <div class="building-actions">
                <button
                  v-if="selectedTileInfo.isAdjacent && selectedTileInfo.building && Object.values(selectedTileInfo.building.storedResources).some(v => v > 0)"
                  class="btn btn-collect"
                  @click="emit('collectBuilding', selectedTile!.x, selectedTile!.y)"
                >
                  收取
                </button>
                <button
                  v-if="selectedTileInfo.isAdjacent && selectedTileInfo.building && selectedTileInfo.building.hp < selectedTileInfo.building.maxHp"
                  class="btn btn-repair"
                  @click="emit('repair', selectedTile!.x, selectedTile!.y)"
                >
                  修复
                </button>
                <button
                  v-if="selectedTileInfo.isAdjacent"
                  class="btn btn-destroy"
                  @click="emit('demolish', selectedTile!.x, selectedTile!.y)"
                >
                  拆除
                </button>
              </div>
            </div>

            <button
              v-if="selectedTileInfo.isTeleport && !selectedTileInfo.isPlayerHere"
              class="btn btn-teleport"
              @click="teleportToSelected"
            >
              传送
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 图例 -->
    <div class="map-legend">
      <div v-for="(color, type) in TILE_COLORS" :key="type" class="legend-item">
        <span class="legend-color" :style="{ backgroundColor: color }"></span>
        <span class="legend-label">{{ TILE_NAMES[type as TileType] }}</span>
      </div>
      <span class="legend-divider">|</span>
      <div class="legend-item">
        <span class="legend-line legend-line--bonus"></span>
        <span class="legend-label">相关加成</span>
      </div>
      <div class="legend-item">
        <span class="legend-line legend-line--none"></span>
        <span class="legend-label">无加成</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.map-panel {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 1rem;
  background: var(--bg-body);
  border-radius: 8px;
}

.map-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.planet-selector {
  display: flex;
  gap: 4px;
  overflow-x: auto;
  padding-bottom: 4px;
}

.planet-tab {
  padding: 6px 14px;
  background: var(--bg-card);
  border: 1px solid var(--border-default);
  border-radius: 6px;
  color: var(--text-secondary);
  cursor: pointer;
  white-space: nowrap;
  font-size: 13px;
  transition: all 0.2s;
}

.planet-tab:hover {
  background: var(--bg-card-hover);
  color: var(--text-light);
}

.planet-tab.active {
  background: var(--accent-cyan);
  color: var(--bg-body);
  font-weight: bold;
  border-color: var(--accent-cyan);
}

.btn-collect-all {
  padding: 6px 14px;
  background: var(--bg-success-strong);
  border: 1px solid var(--accent-cyan);
  border-radius: 6px;
  color: var(--accent-cyan);
  cursor: pointer;
  font-size: 13px;
  white-space: nowrap;
}

.btn-collect-all:hover {
  background: var(--bg-success-stronger);
}


.map-content {
  display: flex;
  gap: 1rem;
}

.map-canvas {
  border: 2px solid var(--border-subtle);
  border-radius: 4px;
  cursor: pointer;
}

.tile-info {
  min-width: 200px;
  background: rgba(255, 255, 255, 0.05);
  border-radius: 8px;
  padding: 0.75rem;
}

.tile-header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.5rem;
}

.tile-icon {
  font-size: 1.5rem;
}

.tile-name {
  color: #fff;
  font-weight: 600;
}

.tile-pos {
  color: var(--text-dimmer);
  font-size: 0.85rem;
}

.tile-status {
  color: var(--text-dimmer);
  font-style: italic;
}

.tile-details {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.tile-resource {
  color: var(--text-dim);
}

.tile-cooldown {
  color: var(--accent-orange);
}

.tile-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 0.5rem;
}

.btn {
  padding: 0.4rem 0.8rem;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 0.85rem;
  transition: all 0.2s;
}

.btn-move {
  background: var(--color-success);
  color: #fff;
}

.btn-collect {
  background: var(--accent-blue);
  color: #fff;
}

.btn-destroy {
  background: var(--quality-mythic);
  color: #fff;
}

.btn-teleport {
  background: var(--color-gold);
  color: #000;
}

.btn-build {
  background: var(--accent-purple);
  color: #fff;
}

.build-section {
  position: relative;
}

.build-menu {
  position: absolute;
  bottom: 100%;
  left: 0;
  background: var(--bg-body);
  border: 1px solid var(--border-subtle);
  border-radius: 6px;
  padding: 4px;
  min-width: 180px;
  z-index: 10;
  box-shadow: 0 -4px 12px rgba(0,0,0,0.5);
}

.build-option {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 8px;
  background: transparent;
  border: none;
  border-radius: 4px;
  color: var(--text-light);
  cursor: pointer;
  text-align: left;
  font-size: 12px;
}

.build-option:hover {
  background: var(--bg-success-strong);
}

.build-opt-icon {
  font-size: 16px;
}

.build-opt-name {
  font-weight: bold;
  color: var(--accent-cyan);
}

.build-opt-desc {
  color: var(--text-dimmer);
  font-size: 11px;
}

.building-info {
  padding: 6px 10px;
  background: var(--bg-success-strong);
  border-radius: 4px;
  color: var(--color-success);
  font-size: 13px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.building-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-weight: bold;
}

.building-hp {
  font-size: 12px;
  color: var(--color-success);
}

.building-hp.damaged {
  color: var(--accent-orange);
}

.building-storage {
  font-size: 11px;
  color: var(--accent-cyan);
  background: rgba(100, 255, 218, 0.1);
  padding: 3px 6px;
  border-radius: 3px;
}

.adjacency-bonus-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 11px;
}

.adjacency-bonus-item {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px;
  background: rgba(100, 255, 218, 0.08);
  border-radius: 3px;
  border-left: 2px solid rgba(100, 255, 218, 0.5);
}

.adjacency-bonus-icon {
  font-size: 10px;
}

.adjacency-bonus-desc {
  color: var(--text-secondary);
  flex: 1;
}

.adjacency-bonus-value {
  color: var(--accent-cyan);
  font-weight: bold;
}

.building-actions {
  display: flex;
  gap: 4px;
  margin-top: 2px;
}

.btn-repair {
  background: var(--accent-orange);
  color: #fff;
}

.btn:hover {
  opacity: 0.8;
  transform: translateY(-1px);
}

.map-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  padding: 0.5rem;
  background: rgba(255, 255, 255, 0.03);
  border-radius: 4px;
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.legend-color {
  width: 12px;
  height: 12px;
  border-radius: 2px;
  border: 1px solid rgba(255, 255, 255, 0.2);
}

.legend-label {
  color: var(--text-dim);
  font-size: 0.8rem;
}

.legend-divider {
  color: var(--text-muted);
  margin: 0 0.25rem;
}

.legend-line {
  display: inline-block;
  width: 20px;
  height: 3px;
  border-radius: 1px;
}

.legend-line--bonus {
  background: rgba(100, 255, 218, 0.7);
  box-shadow: 0 0 4px rgba(100, 255, 218, 0.4);
}

.legend-line--none {
  background: rgba(150, 150, 150, 0.35);
  border-top: 1px dashed rgba(150, 150, 150, 0.5);
  height: 0;
}
</style>
