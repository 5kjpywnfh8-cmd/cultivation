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
 * - 建造模式：格子高亮（绿=可建/红=不可建）、预览、确认对话框
 * - 建造进度显示
 *
 * 设计参考：13-建筑系统设计.md §2.2 摆放UI设计
 */

import { ref, computed, onMounted, onUnmounted, watch, nextTick } from 'vue';
import type { MapTile, TileType, BuildingConfig } from '../systems/MapSystem';
import { getItemName } from '../utils/names';

interface BuildingPanelData {
  hp: number;
  maxHp: number;
  storedResources: Record<string, number>;
  storageCapacities: Record<string, number>;
  type: string;
  level: number;
  productionPerMin: Record<string, number>;
  paused?: boolean;
  autoCollect?: boolean;
  constructionEndsAt?: number;
  cropId?: string;
  nutrition?: number;
  pauseReason?: string;
}

interface FarmCropPanelConfig {
  id: string;
  name: string;
  seedId: string;
  output?: Record<string, number>;
  outputPerMin?: Record<string, number>;
}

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
  buildingData?: Record<string, BuildingPanelData>;
  buildingConfigs?: Record<string, BuildingConfig>;
  farmCropConfigs?: Record<string, FarmCropPanelConfig>;
  inventoryItems?: Record<string, { quantity: number }>;
  /** 建造模式：当前选中的建筑类型（null=非建造模式） */
  buildMode?: string | null;
}>();

const emit = defineEmits<{
  (e: 'move', x: number, y: number): void;
  (e: 'collect', x: number, y: number): void;
  (e: 'destroy', x: number, y: number): void;
  (e: 'teleport', x: number, y: number): void;
  (e: 'build', x: number, y: number, buildingType: string): void;
  (e: 'switchPlanet', planetId: string): void;
  (e: 'collectAll'): void;
  (e: 'demolish', x: number, y: number): void;
  (e: 'repair', x: number, y: number): void;
  (e: 'collectBuilding', x: number, y: number): void;
  (e: 'setFarmCrop', x: number, y: number, cropId: string): void;
  (e: 'applyFertilizer', x: number, y: number, fertilizerId: string): void;
  (e: 'exitBuildMode'): void;
  (e: 'openTechTree'): void;
  (e: 'open-tech-tree'): void;
}>();

const showBuildMenu = ref(false);

type BuildPosition = 'mine' | 'farm' | 'empty';
type BuildCategory = 'production' | 'defense' | 'utility';

/** 建筑选项（配置来自 MapSystem，UI 只保留图标/摆放/分类元数据） */
interface BuildOption {
  type: string;
  icon: string;
  name: string;
  desc: string;
  cost: Record<string, number>;
  buildPosition: BuildPosition;
  category: BuildCategory;
}

interface BuildingUiMeta {
  icon: string;
  buildPosition: BuildPosition;
  category: BuildCategory;
  order: number;
}

const BUILDING_UI_META: Record<string, BuildingUiMeta> = {
  miner: { icon: '⛏', buildPosition: 'mine', category: 'production', order: 10 },
  farm_building: { icon: '🌾', buildPosition: 'farm', category: 'production', order: 20 },
  smelter: { icon: '🔥', buildPosition: 'empty', category: 'production', order: 30 },
  distiller: { icon: '💧', buildPosition: 'empty', category: 'production', order: 40 },
  extractor: { icon: '⚗', buildPosition: 'empty', category: 'production', order: 50 },
  alchemy_furnace: { icon: '🧪', buildPosition: 'empty', category: 'production', order: 60 },
  refining_station: { icon: '💎', buildPosition: 'empty', category: 'production', order: 70 },
  forging_station: { icon: '⚒', buildPosition: 'empty', category: 'production', order: 80 },
  research_bench: { icon: '🔬', buildPosition: 'empty', category: 'utility', order: 90 },
  defense_tower: { icon: '🏰', buildPosition: 'empty', category: 'defense', order: 100 },
  teleport_pad: { icon: '🌀', buildPosition: 'empty', category: 'utility', order: 110 },
  warehouse: { icon: '📦', buildPosition: 'empty', category: 'utility', order: 120 },
  watchtower: { icon: '🔭', buildPosition: 'empty', category: 'utility', order: 130 },
};

const FALLBACK_BUILDING_OPTIONS: BuildOption[] = [
  { type: 'miner', icon: '⛏', name: '矿机', desc: '自动采集矿脉资源', cost: { iron_ore: 15, copper_ore: 10 }, buildPosition: 'mine', category: 'production' },
  { type: 'farm_building', icon: '🌾', name: '灵田设施', desc: '自动种植收获', cost: { wood_crystal: 10, spirit_liquid: 5 }, buildPosition: 'farm', category: 'production' },
  { type: 'smelter', icon: '🔥', name: '熔炼炉', desc: '加工矿石→锭材', cost: { iron_ore: 20, copper_ore: 15 }, buildPosition: 'empty', category: 'production' },
  { type: 'distiller', icon: '💧', name: '蒸馏器', desc: '提纯灵液→精华', cost: { wood_crystal: 15, spirit_liquid: 10 }, buildPosition: 'empty', category: 'production' },
  { type: 'extractor', icon: '⚗', name: '萃取机', desc: '萃取强化材料', cost: { iron_ore: 25, star_dust: 20 }, buildPosition: 'empty', category: 'production' },
  { type: 'alchemy_furnace', icon: '🧪', name: '炼丹炉', desc: '炼制丹药', cost: { wood_crystal: 20, spirit_liquid: 15 }, buildPosition: 'empty', category: 'production' },
  { type: 'refining_station', icon: '💎', name: '精炼台', desc: '精炼高级材料', cost: { alloy_ingot: 10, sky_crystal: 5 }, buildPosition: 'empty', category: 'production' },
  { type: 'forging_station', icon: '⚒', name: '锻造台', desc: '锻造装备核心', cost: { alloy_ingot: 15, refined_iron: 10 }, buildPosition: 'empty', category: 'production' },
  { type: 'research_bench', icon: '🔬', name: '研究台', desc: '制造灵晶并打开科技树', cost: { iron_ore: 20, copper_ore: 15, wood_crystal: 10 }, buildPosition: 'empty', category: 'utility' },
  { type: 'defense_tower', icon: '🏰', name: '防御塔', desc: '保护3x3区域，攻击怪物', cost: { iron_ore: 20, alloy_ingot: 5 }, buildPosition: 'empty', category: 'defense' },
  { type: 'teleport_pad', icon: '🌀', name: '传送阵', desc: '创建传送点，跨星球物流', cost: { chaos_stone: 3, star_dust: 50 }, buildPosition: 'empty', category: 'utility' },
  { type: 'warehouse', icon: '📦', name: '仓库', desc: '扩大资源暂存容量+2小时', cost: { wood_crystal: 15, iron_ore: 10 }, buildPosition: 'empty', category: 'utility' },
  { type: 'watchtower', icon: '🔭', name: '瞭望塔', desc: '扩大视野范围+1格', cost: { iron_ore: 12, copper_ore: 8 }, buildPosition: 'empty', category: 'utility' },
];

const allBuildingOptions = computed<BuildOption[]>(() => {
  const configs = props.buildingConfigs;
  if (!configs || Object.keys(configs).length === 0) return FALLBACK_BUILDING_OPTIONS;

  return Object.entries(configs)
    .map(([type, config]) => {
      const meta = BUILDING_UI_META[type] ?? {
        icon: '🏗',
        buildPosition: 'empty' as BuildPosition,
        category: 'utility' as BuildCategory,
        order: 999,
      };
      return {
        type,
        icon: meta.icon,
        name: config.name,
        desc: config.desc,
        cost: config.cost,
        buildPosition: meta.buildPosition,
        category: meta.category,
      };
    })
    .sort((a, b) => (BUILDING_UI_META[a.type]?.order ?? 999) - (BUILDING_UI_META[b.type]?.order ?? 999));
});

const mineralReserveRows = computed(() => {
  const rows = new Map<string, { resId: string; current: number; max: number; tiles: number }>();

  for (const row of props.tiles) {
    for (const tile of row) {
      if (tile.type !== 'mine' || !tile.resourceId) continue;
      const current = tile.resourceAmount ?? 0;
      const max = tile.maxResourceAmount ?? current;
      const existing = rows.get(tile.resourceId) ?? { resId: tile.resourceId, current: 0, max: 0, tiles: 0 };
      existing.current += current;
      existing.max += max;
      existing.tiles += 1;
      rows.set(tile.resourceId, existing);
    }
  }

  return [...rows.values()]
    .map(row => ({
      ...row,
      percent: row.max > 0 ? Math.round((row.current / row.max) * 100) : 0,
    }))
    .sort((a, b) => getItemName(a.resId).localeCompare(getItemName(b.resId), 'zh-Hans-CN'));
});

const farmSummaryRows = computed(() => {
  const rows: Array<{
    key: string;
    x: number;
    y: number;
    wildResourceId?: string;
    wildHarvestsRemaining?: number;
    cropId?: string;
    nutrition?: number;
    productionPerMin: Record<string, number>;
  }> = [];

  for (const row of props.tiles) {
    for (const tile of row) {
      if (tile.type !== 'farm') continue;
      const building = props.buildingData?.[`${props.selectedPlanet}:${tile.x}:${tile.y}`];
      rows.push({
        key: `${tile.x}:${tile.y}`,
        x: tile.x,
        y: tile.y,
        wildResourceId: tile.wildResourceId,
        wildHarvestsRemaining: tile.wildHarvestsRemaining,
        cropId: building?.cropId,
        nutrition: building?.nutrition,
        productionPerMin: building?.productionPerMin ?? {},
      });
    }
  }

  return rows;
});

function buildingIcon(buildingId?: string): string {
  if (!buildingId) return '';
  return BUILDING_UI_META[buildingId]?.icon ?? '🏗';
}

const canvasRef = ref<HTMLCanvasElement | null>(null);
const selectedTile = ref<{ x: number; y: number } | null>(null);
const tileSize = 40;

/** 建造模式状态 */
const hoveredCell = ref<{ x: number; y: number } | null>(null);
const draggingBuildType = ref<string | null>(null);
const showConfirmDialog = ref(false);
const pendingBuild = ref<{ x: number; y: number; type: string } | null>(null);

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
const mapColumns = computed(() => props.tiles[0]?.length ?? 0);
const mapRows = computed(() => props.tiles.length);
const revealedTileCount = computed(() => props.tiles.flat().filter(tile => tile.status !== 'hidden').length);
const buildingTileCount = computed(() => props.tiles.flat().filter(tile => tile.buildingId).length);
const activeBuildOption = computed(() => props.buildMode ? getBuildOption(props.buildMode) : null);

function getCanvasCellFromEvent(event: MouseEvent | DragEvent): { x: number; y: number } | null {
  const canvas = canvasRef.value;
  if (!canvas) return null;

  const rect = canvas.getBoundingClientRect();
  const cols = props.tiles[0]?.length ?? 0;
  const rows = props.tiles.length;
  if (cols <= 0 || rows <= 0 || rect.width <= 0 || rect.height <= 0) return null;

  const internalX = (event.clientX - rect.left) * (canvas.width / rect.width);
  const internalY = (event.clientY - rect.top) * (canvas.height / rect.height);
  const x = Math.floor(internalX / tileSize);
  const y = Math.floor(internalY / tileSize);

  if (x < 0 || x >= cols || y < 0 || y >= rows) return null;
  return { x, y };
}

/** 绘制地图 */
function drawMap() {
  const canvas = canvasRef.value;
  if (!canvas) return;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const tiles = props.tiles;
  if (!tiles.length) return;
  const activeBuildType = props.buildMode ?? draggingBuildType.value;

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

      if (tile.status !== 'hidden' && tile.buildingId) {
        ctx.strokeStyle = '#64ffda';
        ctx.lineWidth = 2;
        ctx.strokeRect(px + 3, py + 3, tileSize - 7, tileSize - 7);

        ctx.fillStyle = 'rgba(9, 14, 20, 0.9)';
        ctx.fillRect(px + tileSize - 19, py + 2, 17, 17);
        ctx.strokeStyle = 'rgba(100, 255, 218, 0.85)';
        ctx.lineWidth = 1;
        ctx.strokeRect(px + tileSize - 19, py + 2, 17, 17);

        ctx.font = '13px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(buildingIcon(tile.buildingId), px + tileSize - 10.5, py + 10.5);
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

      // ===== 建造模式格子高亮 =====
      if (activeBuildType && tile.status !== 'hidden') {
        const buildable = canBuildHere(x, y, activeBuildType);
        // 半透明覆盖层
        if (buildable) {
          ctx.fillStyle = 'rgba(76, 175, 80, 0.25)';
          ctx.fillRect(px, py, tileSize - 1, tileSize - 1);
          // 绿色边框
          ctx.strokeStyle = 'rgba(76, 175, 80, 0.6)';
          ctx.lineWidth = 2;
          ctx.setLineDash([]);
          ctx.strokeRect(px + 1, py + 1, tileSize - 3, tileSize - 3);
        } else {
          ctx.fillStyle = 'rgba(244, 67, 54, 0.15)';
          ctx.fillRect(px, py, tileSize - 1, tileSize - 1);
        }
      }
    }
  }

  // ===== 建造模式悬停预览 =====
  if (activeBuildType && hoveredCell.value) {
    const hx = hoveredCell.value.x;
    const hy = hoveredCell.value.y;
    const tile = props.tiles[hy]?.[hx];
    if (tile && tile.status !== 'hidden') {
      const px = hx * tileSize;
      const py = hy * tileSize;
      const buildable = canBuildHere(hx, hy, activeBuildType);
      const option = getBuildOption(activeBuildType);

      // 高亮边框
      ctx.strokeStyle = buildable ? '#4caf50' : '#f44336';
      ctx.lineWidth = 3;
      ctx.setLineDash([]);
      ctx.strokeRect(px + 1, py + 1, tileSize - 3, tileSize - 3);

      // 半透明建筑预览
      if (option && buildable) {
        ctx.globalAlpha = 0.7;
        ctx.fillStyle = buildable ? 'rgba(76, 175, 80, 0.2)' : 'rgba(244, 67, 54, 0.15)';
        ctx.fillRect(px, py, tileSize - 1, tileSize - 1);
        ctx.globalAlpha = 1.0;

        ctx.font = '24px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(option.icon, px + tileSize / 2, py + tileSize / 2);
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
  const cell = getCanvasCellFromEvent(event);
  if (!cell) return;
  const { x, y } = cell;

  // 建造模式：点击确认放置位置
  if (props.buildMode) {
    if (canBuildHere(x, y, props.buildMode)) {
      pendingBuild.value = { x, y, type: props.buildMode };
      showConfirmDialog.value = true;
    }
    return;
  }

  // 普通模式：选中格子
  selectedTile.value = { x, y };
  showBuildMenu.value = false;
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

/** 获取建筑选项配置 */
function getBuildOption(buildingType: string): BuildOption | undefined {
  return allBuildingOptions.value.find(b => b.type === buildingType);
}

/** 检查指定格子是否可以放置指定类型的建筑 */
function canBuildHere(x: number, y: number, buildingType: string): boolean {
  const tile = props.tiles[y]?.[x];
  if (!tile) return false;
  if (tile.status === 'hidden') return false;
  if (tile.buildingId) return false;

  const option = getBuildOption(buildingType);
  if (!option) return false;

  // 检查格子类型是否匹配建筑放置要求
  if (option.buildPosition === 'mine' && tile.type !== 'mine') return false;
  if (option.buildPosition === 'farm' && tile.type !== 'farm') return false;
  if (option.buildPosition === 'empty' && tile.type !== 'empty') return false;

  // 检查是否相邻（需要相邻格子才能建造）
  if (props.playerPos) {
    const dx = Math.abs(x - props.playerPos.x);
    const dy = Math.abs(y - props.playerPos.y);
    if (dx + dy > 1) return false;
  }

  return true;
}

const selectedBuildOptions = computed(() => {
  if (!selectedTile.value) return [];
  return allBuildingOptions.value.filter(option =>
    canBuildHere(selectedTile.value!.x, selectedTile.value!.y, option.type)
  );
});

/** 建造确认对话框信息 */
const confirmBuildInfo = computed(() => {
  if (!pendingBuild.value) return null;
  const option = getBuildOption(pendingBuild.value.type);
  if (!option) return null;

  const materialChecks = Object.entries(option.cost).map(([matId, needed]) => {
    const owned = props.inventoryItems?.[matId]?.quantity ?? 0;
    return { matId, needed, owned, sufficient: owned >= needed };
  });

  return {
    type: option.type,
    name: option.name,
    icon: option.icon,
    x: pendingBuild.value.x,
    y: pendingBuild.value.y,
    cost: option.cost,
    materialChecks,
    allSufficient: materialChecks.every(m => m.sufficient),
  };
});

/** 进入建造确认 */
function handleBuildConfirm() {
  if (!pendingBuild.value) return;
  emit('build', pendingBuild.value.x, pendingBuild.value.y, pendingBuild.value.type);
  pendingBuild.value = null;
  showConfirmDialog.value = false;
  emit('exitBuildMode');
}

/** 取消建造 */
function handleBuildCancel() {
  pendingBuild.value = null;
  showConfirmDialog.value = false;
  emit('exitBuildMode');
}

/** 鼠标移动处理（建造模式下追踪hover格子） */
function handleMouseMove(event: MouseEvent) {
  if (!props.buildMode && !draggingBuildType.value) return;
  hoveredCell.value = getCanvasCellFromEvent(event);
}

function handleBuildDragStart(event: DragEvent, buildingType: string) {
  draggingBuildType.value = buildingType;
  event.dataTransfer?.setData('application/x-building-type', buildingType);
  event.dataTransfer?.setData('text/plain', buildingType);
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'copy';
  }
  nextTick(drawMap);
}

function handleBuildDragEnd() {
  draggingBuildType.value = null;
  hoveredCell.value = null;
  nextTick(drawMap);
}

function handleCanvasDragOver(event: DragEvent) {
  hoveredCell.value = getCanvasCellFromEvent(event);
  event.dataTransfer!.dropEffect = 'copy';
  nextTick(drawMap);
}

function handleCanvasDrop(event: DragEvent) {
  const buildingType = event.dataTransfer?.getData('application/x-building-type')
    || event.dataTransfer?.getData('text/plain')
    || draggingBuildType.value;
  const cell = hoveredCell.value;

  draggingBuildType.value = null;
  hoveredCell.value = null;
  if (!buildingType || !cell) {
    nextTick(drawMap);
    return;
  }

  const { x, y } = cell;
  if (canBuildHere(x, y, buildingType)) {
    pendingBuild.value = { x, y, type: buildingType };
    showConfirmDialog.value = true;
  }
  nextTick(drawMap);
}

/** 右键处理：打开快捷建造菜单 */
function handleRightClick(event: MouseEvent) {
  event.preventDefault();
  const cell = getCanvasCellFromEvent(event);
  if (!cell) return;

  selectedTile.value = cell;
  showBuildMenu.value = true;
}

/** 键盘处理：Esc取消建造模式 */
function handleKeyDown(event: KeyboardEvent) {
  if (event.key === 'Escape' && props.buildMode) {
    emit('exitBuildMode');
  }
}

function openTechTree() {
  emit('openTechTree');
  emit('open-tech-tree');
}

const BUILDING_NAMES: Record<string, string> = {
  miner: '矿机',
  farm_building: '灵田设施',
  smelter: '熔炼炉',
  distiller: '蒸馏器',
  extractor: '萃取机',
  alchemy_furnace: '炼丹炉',
  refining_station: '精炼台',
  forging_station: '锻造台',
  research_bench: '研究台',
  defense_tower: '防御塔',
  teleport_pad: '传送阵',
  warehouse: '仓库',
  watchtower: '瞭望塔',
};

/** 建筑等级效率（对应设计文档13-建筑系统设计.md 3.1节） */
const LEVEL_EFFICIENCY: Record<number, number> = {
  1: 50,
  2: 75,
  3: 100,
};

/** 选中格子信息 */
const selectedTileInfo = computed(() => {
  if (!selectedTile.value) return null;

  const tile = props.tiles[selectedTile.value.y]?.[selectedTile.value.x];
  if (!tile) return null;

  const isAdjacent = props.playerPos
    ? Math.abs(selectedTile.value.x - props.playerPos.x) + Math.abs(selectedTile.value.y - props.playerPos.y) === 1
    : false;
  const isPlayerHere = props.playerPos?.x === selectedTile.value.x && props.playerPos?.y === selectedTile.value.y;
  const canOperate = isAdjacent || isPlayerHere;

  const isTeleport = props.unlockedTeleports.some(
    t => t.x === selectedTile.value!.x && t.y === selectedTile.value!.y
  );

  // 建筑数据
  const bKey = `${props.selectedPlanet}:${selectedTile.value.x}:${selectedTile.value.y}`;
  const building = props.buildingData?.[bKey] ?? null;

  // 相邻加成信息（含邻居建筑名称）
  const adjacencyBonuses: Array<{ desc: string; strength: number; neighborName: string }> = [];
  const selX = selectedTile.value.x;
  const selY = selectedTile.value.y;
  if (tile.buildingId && props.adjacencyLines) {
    for (const line of props.adjacencyLines) {
      const fromMatch = line.from.x === selX && line.from.y === selY;
      const toMatch = line.to.x === selX && line.to.y === selY;
      if ((fromMatch || toMatch) && line.strength > 1) {
        // 确定邻居建筑位置和名称
        const neighborX: number = fromMatch ? line.to.x : line.from.x;
        const neighborY: number = fromMatch ? line.to.y : line.from.y;
        const neighborTile = props.tiles[neighborY]?.[neighborX];
        const neighborName = neighborTile?.buildingId
          ? (BUILDING_NAMES[neighborTile.buildingId] ?? neighborTile.buildingId)
          : '未知';
        adjacencyBonuses.push({ desc: line.desc, strength: line.strength, neighborName });
      }
    }
  }

  // 效率计算
  const baseEfficiency = building ? (LEVEL_EFFICIENCY[building.level] ?? 50) : 0;
  const hpEfficiency = building
    ? (building.hp / building.maxHp >= 0.5 ? 100 : Math.round((building.hp / building.maxHp) * 200))
    : 100;
  const adjacencyMultiplier = adjacencyBonuses.length > 0
    ? adjacencyBonuses.reduce((acc, b) => acc * b.strength, 1)
    : 1;
  const adjacencyPercent = Math.round((adjacencyMultiplier - 1) * 100);
  const finalEfficiency = Math.round(baseEfficiency * (hpEfficiency / 100) * adjacencyMultiplier);

  return {
    tile,
    isAdjacent,
    canOperate,
    isTeleport,
    isPlayerHere,
    building,
    buildingName: tile.buildingId ? (BUILDING_NAMES[tile.buildingId] ?? tile.buildingId) : null,
    adjacencyBonuses,
    baseEfficiency,
    hpEfficiency,
    adjacencyPercent,
    finalEfficiency,
  };
});

/** 格式化工时 */
function formatConstructionTime(endTime: number): string {
  const remaining = endTime - Date.now();
  if (remaining <= 0) return '即将完成...';
  const sec = Math.ceil(remaining / 1000);
  if (sec < 60) return `${sec}秒`;
  const min = Math.floor(sec / 60);
  const remSec = sec % 60;
  if (min < 60) return `${min}分${remSec}秒`;
  const hr = Math.floor(min / 60);
  return `${hr}时${min % 60}分`;
}

/** 建造进度百分比 */
function constructionPercent(endTime: number): number {
  const total = 60 * 1000; // Lv1 建造时间 1分钟
  const elapsed = total - (endTime - Date.now());
  return Math.min(100, Math.max(0, (elapsed / total) * 100));
}

/** 材料ID转显示名称 */
function materialName(matId: string): string {
  return getItemName(matId);
}

function getFarmCropName(cropId?: string): string {
  if (!cropId) return '未选择作物';
  return props.farmCropConfigs?.[cropId]?.name ?? cropId;
}

function getCropSeedId(cropId: string): string {
  return props.farmCropConfigs?.[cropId]?.seedId ?? '';
}

function getSeedCount(cropId: string): number {
  const seedId = getCropSeedId(cropId);
  return seedId ? (props.inventoryItems?.[seedId]?.quantity ?? 0) : 0;
}

function setSelectedFarmCrop(cropId: string) {
  if (!selectedTile.value) return;
  emit('setFarmCrop', selectedTile.value.x, selectedTile.value.y, cropId);
}

function applySelectedFarmFertilizer() {
  if (!selectedTile.value) return;
  emit('applyFertilizer', selectedTile.value.x, selectedTile.value.y, 'basic_fertilizer');
}

function formatCooldown(endTime?: number): string {
  if (!endTime || Date.now() >= endTime) return '无';

  const remainingSec = Math.ceil((endTime - Date.now()) / 1000);
  if (remainingSec < 60) return `${remainingSec}秒`;

  const minutes = Math.floor(remainingSec / 60);
  const seconds = remainingSec % 60;
  if (minutes < 60) return seconds > 0 ? `${minutes}分${seconds}秒` : `${minutes}分`;

  const hours = Math.floor(minutes / 60);
  const restMinutes = minutes % 60;
  return restMinutes > 0 ? `${hours}时${restMinutes}分` : `${hours}时`;
}

function storageRows(building: BuildingPanelData): Array<{ resId: string; amount: number; capacity: number }> {
  const ids = new Set<string>();
  Object.keys(building.productionPerMin ?? {}).forEach(id => ids.add(id));
  Object.keys(building.storageCapacities ?? {}).forEach(id => ids.add(id));
  Object.keys(building.storedResources ?? {}).forEach(id => ids.add(id));

  return [...ids]
    .map(resId => ({
      resId,
      amount: building.storedResources[resId] ?? 0,
      capacity: building.storageCapacities[resId] ?? 0,
    }))
    .filter(row => row.amount > 0 || row.capacity > 0);
}

// 监听变化重绘
watch(() => props.tiles, () => nextTick(drawMap), { deep: true });
watch(() => props.playerPos, () => nextTick(drawMap), { deep: true });
watch(() => props.unlockedTeleports, () => nextTick(drawMap), { deep: true });
watch(() => props.visionRange, () => nextTick(drawMap));
watch(() => props.adjacencyLines, () => nextTick(drawMap), { deep: true });
watch(selectedTile, () => nextTick(drawMap));

onMounted(() => {
  drawMap();
  document.addEventListener('keydown', handleKeyDown);
});

onUnmounted(() => {
  document.removeEventListener('keydown', handleKeyDown);
});
</script>

<template>
  <div class="map-panel planet-console">
    <div class="planet-toolbar">
      <div class="planet-toolbar-main">
        <div class="planet-title-block">
          <span class="planet-kicker">星球控制台</span>
          <strong class="planet-title">{{ planetName }}</strong>
        </div>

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
      </div>

      <button class="btn-collect-all" @click="emit('collectAll')" title="收取所有建筑资源">
        📦 一键收取
      </button>
    </div>

    <div class="planet-console-body map-content">
      <section class="map-stage map-board">
        <div class="map-stage-header">
          <div>
            <span class="map-stage-label">星图矩阵</span>
            <strong class="map-stage-title">{{ planetName }}</strong>
          </div>
          <div class="map-stage-meta">
            <span>{{ mapColumns }}×{{ mapRows }}</span>
            <span>{{ revealedTileCount }}/{{ mapColumns * mapRows }} 已探索</span>
            <span>视野 {{ visionRange * 2 + 1 }}×{{ visionRange * 2 + 1 }}</span>
            <span>建筑 {{ buildingTileCount }}</span>
          </div>
        </div>

        <div v-if="buildMode" class="build-mode-bar">
          <span class="build-mode-icon">{{ activeBuildOption?.icon ?? '🏗' }}</span>
          <span class="build-mode-text">
            建造模式：<strong>{{ activeBuildOption?.name ?? buildMode }}</strong>
          </span>
          <span class="build-mode-desc">{{ activeBuildOption?.desc ?? '' }}</span>
          <span class="build-mode-hint">待放置</span>
          <button class="build-mode-exit" @click="emit('exitBuildMode')">✕</button>
        </div>

        <div class="canvas-shell">
          <canvas
            ref="canvasRef"
            :width="canvasWidth"
            :height="canvasHeight"
            class="map-canvas"
            :class="{ 'build-mode-cursor': !!buildMode }"
            @click="handleClick"
            @mousemove="handleMouseMove"
            @dragover.prevent="handleCanvasDragOver"
            @drop.prevent="handleCanvasDrop"
            @contextmenu="handleRightClick"
          />
        </div>
      </section>

      <aside class="planet-inspector map-side-panel">
        <section class="map-resource-scan">
          <div class="inspector-section-header">
            <span class="inspector-label">资源扫描</span>
            <strong class="mineral-reserve-title">矿物总储量</strong>
          </div>
          <div v-if="mineralReserveRows.length === 0" class="mineral-reserve-empty">暂无矿脉</div>
          <div v-else class="mineral-reserve-list">
            <div v-for="row in mineralReserveRows" :key="row.resId" class="mineral-reserve-row">
              <div class="reserve-row-main">
                <span class="reserve-name">{{ getItemName(row.resId) }}</span>
                <span class="reserve-value">{{ row.current }}/{{ row.max }}</span>
              </div>
              <div class="reserve-meter" aria-hidden="true">
                <span :style="{ width: row.percent + '%' }"></span>
              </div>
              <div class="reserve-row-meta">
                <span>{{ row.tiles }}处矿脉</span>
                <span>{{ row.percent }}%</span>
              </div>
            </div>
          </div>
          <div class="farm-summary-list" v-if="farmSummaryRows.length > 0">
            <div class="farm-summary-title">灵田扫描</div>
            <div v-for="row in farmSummaryRows" :key="row.key" class="farm-summary-row">
              <span>({{ row.x }}, {{ row.y }})</span>
              <span v-if="row.cropId">{{ getFarmCropName(row.cropId) }}</span>
              <span v-else-if="row.wildResourceId">野生 {{ getItemName(row.wildResourceId) }} x{{ row.wildHarvestsRemaining ?? 0 }}</span>
              <span v-else>可种植空地</span>
              <span v-if="row.nutrition !== undefined">营养 {{ Math.round(row.nutrition) }}%</span>
            </div>
          </div>
        </section>

        <section v-if="selectedTileInfo" class="inspector-section tile-info">
          <div class="tile-header">
            <span class="tile-icon">{{ TILE_ICONS[selectedTileInfo.tile.type] }}</span>
            <div class="tile-heading">
              <span class="tile-name">{{ TILE_NAMES[selectedTileInfo.tile.type] }}</span>
              <span class="tile-pos">({{ selectedTile?.x }}, {{ selectedTile?.y }})</span>
            </div>
          </div>

          <div v-if="selectedTileInfo.tile.status === 'hidden'" class="tile-status">
            🔒 未探索
          </div>

          <div v-else class="tile-details">
            <div class="tile-stat-grid">
              <div v-if="selectedTileInfo.tile.resourceId" class="tile-stat tile-resource">
                <span>资源: {{ getItemName(selectedTileInfo.tile.resourceId) }}</span>
              </div>

              <div v-if="selectedTileInfo.tile.resourceId" class="tile-stat tile-reserve">
                <span>储量: {{ selectedTileInfo.tile.resourceAmount ?? 0 }}/{{ selectedTileInfo.tile.maxResourceAmount ?? selectedTileInfo.tile.resourceAmount ?? 0 }}</span>
              </div>

              <div v-if="selectedTileInfo.tile.resourceId" class="tile-stat tile-cooldown">
                <span>冷却: {{ formatCooldown(selectedTileInfo.tile.cooldownEndsAt) }}</span>
              </div>
            </div>

            <div v-if="selectedTileInfo.tile.type === 'farm' && !selectedTileInfo.tile.buildingId" class="tile-stat tile-farm-wild">
              <span>野生资源: {{ selectedTileInfo.tile.wildResourceId ? getItemName(selectedTileInfo.tile.wildResourceId) : '已采尽' }}</span>
              <span>剩余采集: {{ selectedTileInfo.tile.wildHarvestsRemaining ?? 0 }}</span>
            </div>

            <div v-if="selectedTileInfo.tile.buildingId" class="building-info">
              <div class="building-header">
                <span>🏗 {{ selectedTileInfo.buildingName }} Lv{{ selectedTileInfo.building?.level ?? 1 }}</span>
                <span
                  v-if="selectedTileInfo.building"
                  class="building-hp"
                  :class="{ damaged: selectedTileInfo.building.hp < selectedTileInfo.building.maxHp }"
                >
                  HP {{ selectedTileInfo.building.hp }}/{{ selectedTileInfo.building.maxHp }}
                </span>
              </div>

              <div v-if="selectedTileInfo.building?.constructionEndsAt && Date.now() < selectedTileInfo.building.constructionEndsAt" class="construction-progress">
                <div class="construction-label">
                  <span>建造中</span>
                  <span>{{ formatConstructionTime(selectedTileInfo.building.constructionEndsAt) }}</span>
                </div>
                <div class="construction-bar">
                  <div class="construction-fill" :style="{ width: constructionPercent(selectedTileInfo.building.constructionEndsAt) + '%' }" />
                </div>
              </div>

              <div v-if="selectedTileInfo.building" class="efficiency-panel">
                <div class="eff-row">
                  <span class="eff-label">基础效率</span>
                  <span class="eff-value">{{ selectedTileInfo.baseEfficiency }}%</span>
                </div>
                <div v-if="selectedTileInfo.hpEfficiency < 100" class="eff-row eff-warn">
                  <span class="eff-label">HP减益</span>
                  <span class="eff-value">{{ selectedTileInfo.hpEfficiency }}%</span>
                </div>
                <div v-if="selectedTileInfo.adjacencyBonuses.length > 0" class="eff-row eff-bonus">
                  <span class="eff-label">相邻加成</span>
                  <span class="eff-value">+{{ selectedTileInfo.adjacencyPercent }}%</span>
                </div>
                <div class="eff-row eff-final">
                  <span class="eff-label">最终效率</span>
                  <span class="eff-value">{{ selectedTileInfo.finalEfficiency }}%</span>
                </div>
              </div>

              <div v-if="selectedTileInfo.adjacencyBonuses.length > 0" class="adjacency-bonus-list">
                <div class="adjacency-bonus-title">相邻加成</div>
                <div v-for="(bonus, idx) in selectedTileInfo.adjacencyBonuses" :key="idx" class="adjacency-bonus-item">
                  <span class="adjacency-bonus-neighbor">{{ bonus.neighborName }}</span>
                  <span class="adjacency-bonus-desc">{{ bonus.desc }}</span>
                  <span class="adjacency-bonus-value">+{{ Math.round((bonus.strength - 1) * 100) }}%</span>
                </div>
              </div>

              <div v-if="selectedTileInfo.building && Object.keys(selectedTileInfo.building.productionPerMin).length > 0" class="production-preview">
                <div class="production-title">产出效率</div>
                <div v-for="(perMin, resId) in selectedTileInfo.building.productionPerMin" :key="resId" class="production-item">
                  <span class="production-res">{{ getItemName(resId) }}</span>
                  <span class="production-rate">×{{ (perMin * selectedTileInfo.finalEfficiency / 100).toFixed(1) }}/分钟</span>
                </div>
              </div>

              <div v-if="selectedTileInfo.building && storageRows(selectedTileInfo.building).length > 0" class="building-storage">
                <div class="storage-title">暂存</div>
                <div v-for="row in storageRows(selectedTileInfo.building)" :key="row.resId" class="storage-row">
                  <span>{{ getItemName(row.resId) }}</span>
                  <span>×{{ row.amount }} / 容量{{ row.capacity }}</span>
                </div>
              </div>
            </div>

            <div v-if="selectedTileInfo.building?.type === 'farm_building'" class="farm-building-controls">
              <div class="farm-crop-current">
                <span>作物 cropId: {{ getFarmCropName(selectedTileInfo.building.cropId) }}</span>
                <span>营养度 nutrition: {{ Math.round(selectedTileInfo.building.nutrition ?? 100) }}%</span>
              </div>
              <div class="farm-crop-options">
                <button
                  v-for="crop in farmCropConfigs"
                  :key="crop.id"
                  class="farm-crop-option"
                  :disabled="getSeedCount(crop.id) <= 0"
                  @click="setSelectedFarmCrop(crop.id)"
                >
                  {{ crop.name }} seedId {{ crop.seedId }} x{{ getSeedCount(crop.id) }}
                </button>
              </div>
              <button class="btn btn-fertilizer" @click="applySelectedFarmFertilizer">
                使用肥料 fertilizer
              </button>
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
                v-if="selectedTileInfo.canOperate && (selectedTileInfo.tile.type === 'mine' || selectedTileInfo.tile.type === 'farm' || selectedTileInfo.tile.type === 'nest')"
                class="btn btn-collect"
                @click="collectSelected"
              >
                {{ selectedTileInfo.tile.type === 'nest' ? '清剿' : '采集' }}
              </button>

              <button
                v-if="selectedTileInfo.canOperate && selectedTileInfo.tile.type === 'obstacle'"
                class="btn btn-destroy"
                @click="destroySelected"
              >
                破坏
              </button>

              <div
                v-if="selectedTileInfo.canOperate && (selectedTileInfo.tile.type === 'empty' || selectedTileInfo.tile.type === 'mine' || selectedTileInfo.tile.type === 'farm') && !selectedTileInfo.tile.buildingId"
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
                    v-for="opt in selectedBuildOptions"
                    :key="opt.type"
                    class="build-option"
                    draggable="true"
                    @dragstart="handleBuildDragStart($event, opt.type)"
                    @dragend="handleBuildDragEnd"
                    @click="emit('build', selectedTile!.x, selectedTile!.y, opt.type); showBuildMenu = false"
                  >
                    <span class="build-opt-icon">{{ opt.icon }}</span>
                    <span class="build-opt-name">{{ opt.name }}</span>
                    <span class="build-opt-desc">{{ opt.desc }}</span>
                  </button>
                </div>
              </div>

              <button
                v-if="selectedTileInfo.building && selectedTileInfo.building.type === 'research_bench' && !selectedTileInfo.building.constructionEndsAt && selectedTileInfo.building.hp > 0"
                class="btn btn-build"
                @click="openTechTree"
              >
                打开科技树
              </button>
              <button
                v-if="selectedTileInfo.canOperate && selectedTileInfo.building && Object.values(selectedTileInfo.building.storedResources).some(v => v > 0)"
                class="btn btn-collect"
                @click="emit('collectBuilding', selectedTile!.x, selectedTile!.y)"
              >
                收取
              </button>
              <button
                v-if="selectedTileInfo.canOperate && selectedTileInfo.building && selectedTileInfo.building.hp < selectedTileInfo.building.maxHp"
                class="btn btn-repair"
                @click="emit('repair', selectedTile!.x, selectedTile!.y)"
              >
                修复
              </button>
              <button
                v-if="selectedTileInfo.canOperate && selectedTileInfo.tile.buildingId"
                class="btn btn-destroy"
                @click="emit('demolish', selectedTile!.x, selectedTile!.y)"
              >
                拆除
              </button>

              <button
                v-if="selectedTileInfo.isTeleport && !selectedTileInfo.isPlayerHere"
                class="btn btn-teleport"
                @click="teleportToSelected"
              >
                传送
              </button>
            </div>
          </div>
        </section>

        <section v-else class="inspector-section tile-info tile-info-empty">
          <div class="tile-header">
            <span class="tile-icon">◇</span>
            <div class="tile-heading">
              <span class="tile-name">未选择格子</span>
              <span class="tile-pos">等待扫描</span>
            </div>
          </div>
        </section>
      </aside>
    </div>

    <div v-if="showConfirmDialog && confirmBuildInfo" class="confirm-overlay" @click.self="handleBuildCancel">
      <div class="confirm-dialog">
        <div class="confirm-header">
          <span class="confirm-icon">{{ confirmBuildInfo.icon }}</span>
          <span class="confirm-title">确认建造 {{ confirmBuildInfo.name }}</span>
          <button class="confirm-close" @click="handleBuildCancel">✕</button>
        </div>

        <div class="confirm-body">
          <div class="confirm-pos">
            位置: ({{ confirmBuildInfo.x }}, {{ confirmBuildInfo.y }})
          </div>

          <div
            v-if="confirmBuildInfo.type === 'farm_building' && (tiles[confirmBuildInfo.y]?.[confirmBuildInfo.x]?.wildHarvestsRemaining ?? 0) > 0"
            class="wild-resource-warning"
          >
            会覆盖未采集的野生资源，请确认后建造。
          </div>

          <div class="confirm-costs">
            <div class="confirm-cost-title">建造消耗：</div>
            <div
              v-for="mat in confirmBuildInfo.materialChecks"
              :key="mat.matId"
              class="confirm-cost-item"
              :class="{ insufficient: !mat.sufficient }"
            >
              <span class="cost-name">{{ materialName(mat.matId) }}</span>
              <span class="cost-amount">
                <template v-if="mat.sufficient">{{ mat.owned }}/{{ mat.needed }}</template>
                <template v-else><span class="cost-short">{{ mat.owned }}</span>/{{ mat.needed }} ⚠不足</template>
              </span>
            </div>
          </div>
        </div>

        <div class="confirm-actions">
          <button class="btn btn-cancel-dlg" @click="handleBuildCancel">取消</button>
          <button
            class="btn btn-confirm-dlg"
            :disabled="!confirmBuildInfo.allSufficient"
            @click="handleBuildConfirm"
          >
            {{ confirmBuildInfo.allSufficient ? '确认建造 ✓' : '材料不足' }}
          </button>
        </div>
      </div>
    </div>

    <div class="map-legend planet-console-legend">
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
  align-items: flex-start;
}

.map-board {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-width: 0;
}

.map-canvas {
  border: 2px solid var(--border-subtle);
  border-radius: 4px;
  cursor: pointer;
  max-width: 100%;
  height: auto;
}

.map-side-panel {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-width: 240px;
  width: 280px;
}

.mineral-reserve-panel {
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(100, 255, 218, 0.16);
  border-radius: 8px;
  padding: 0.75rem;
}

.mineral-reserve-title {
  color: var(--text-light);
  font-size: 13px;
  font-weight: 700;
  margin-bottom: 0.6rem;
}

.mineral-reserve-empty {
  color: var(--text-dimmer);
  font-size: 12px;
}

.mineral-reserve-list {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.mineral-reserve-row {
  display: flex;
  flex-direction: column;
  gap: 0.18rem;
  padding: 0.45rem 0;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
}

.mineral-reserve-row:first-child {
  border-top: none;
  padding-top: 0;
}

.reserve-row-main,
.reserve-row-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.reserve-name {
  color: var(--text-secondary);
  font-size: 12px;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.reserve-value {
  color: var(--accent-cyan);
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
}

.reserve-row-meta {
  color: var(--text-dimmer);
  font-size: 11px;
}

.tile-info {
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

.tile-resource,
.tile-reserve {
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
  padding: 5px 6px;
  border-radius: 3px;
}

.storage-title {
  margin-bottom: 3px;
  color: var(--text-light);
  font-weight: 600;
}

.storage-row {
  display: flex;
  justify-content: space-between;
  gap: 10px;
}

/* 效率详情面板 */
.efficiency-panel {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 6px 8px;
  background: rgba(255, 255, 255, 0.03);
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.06);
  font-size: 12px;
}

.eff-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1px 0;
}

.eff-label {
  color: var(--text-secondary);
}

.eff-value {
  color: var(--text-light);
  font-weight: 500;
}

.eff-warn .eff-value {
  color: var(--accent-orange);
}

.eff-bonus .eff-value {
  color: var(--accent-cyan);
}

.eff-final {
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  margin-top: 2px;
  padding-top: 3px;
}

.eff-final .eff-label {
  color: var(--text-light);
  font-weight: 600;
}

.eff-final .eff-value {
  color: var(--accent-cyan);
  font-weight: 700;
  font-size: 13px;
}

/* 相邻加成详情 */
.adjacency-bonus-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 11px;
}

.adjacency-bonus-title {
  color: var(--text-dim);
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  margin-bottom: 2px;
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

.adjacency-bonus-neighbor {
  color: var(--accent-cyan);
  font-weight: 500;
  white-space: nowrap;
}

.adjacency-bonus-desc {
  color: var(--text-secondary);
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.adjacency-bonus-value {
  color: var(--accent-cyan);
  font-weight: bold;
  white-space: nowrap;
}

/* 产出预览 */
.production-preview {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 11px;
}

.production-title {
  color: var(--text-dim);
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  margin-bottom: 2px;
}

.production-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 2px 6px;
  background: rgba(76, 175, 80, 0.08);
  border-radius: 3px;
  border-left: 2px solid rgba(76, 175, 80, 0.5);
}

.production-res {
  color: var(--text-secondary);
}

.production-rate {
  color: #4caf50;
  font-weight: 500;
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

/* Planet console redesign */
.planet-console {
  --console-bg: #0a0e1a;
  --console-panel: rgba(20, 31, 55, 0.92);
  --console-panel-soft: rgba(15, 24, 43, 0.78);
  --console-line: rgba(100, 255, 218, 0.18);
  --console-line-strong: rgba(100, 255, 218, 0.34);
  --console-gold: var(--color-gold-warm, #f0c040);
  --console-cyan: var(--accent-cyan, #64ffda);
  --console-muted: var(--text-secondary, #8892b0);
  gap: 12px;
  padding: 14px;
  background:
    linear-gradient(180deg, rgba(10, 14, 26, 0.98), rgba(11, 18, 34, 0.96)),
    var(--bg-body, #1a1a2e);
  border: 1px solid rgba(100, 255, 218, 0.16);
  border-radius: 8px;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.04);
}

.planet-toolbar {
  display: flex;
  align-items: stretch;
  justify-content: space-between;
  gap: 12px;
  min-width: 0;
}

.planet-toolbar-main {
  display: grid;
  grid-template-columns: minmax(128px, auto) minmax(0, 1fr);
  gap: 12px;
  align-items: center;
  min-width: 0;
  flex: 1;
}

.planet-title-block {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  padding: 8px 12px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(240, 192, 64, 0.18);
  border-radius: 8px;
}

.planet-kicker,
.map-stage-label,
.inspector-label {
  color: var(--console-muted);
  font-size: 11px;
  line-height: 1;
}

.planet-title,
.map-stage-title {
  color: var(--text-primary, #ecf0f1);
  font-size: 16px;
  line-height: 1.25;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.planet-console .planet-selector {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding: 3px;
  overflow-x: auto;
  background: rgba(0, 0, 0, 0.16);
  border: 1px solid rgba(255, 255, 255, 0.07);
  border-radius: 8px;
}

.planet-console .planet-tab {
  flex: 0 0 auto;
  min-height: 34px;
  padding: 7px 12px;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 6px;
  color: var(--text-secondary, #8892b0);
  font-size: 13px;
}

.planet-console .planet-tab:hover {
  background: rgba(74, 144, 226, 0.15);
  border-color: rgba(74, 144, 226, 0.3);
  color: var(--text-primary, #ecf0f1);
}

.planet-console .planet-tab.active {
  background: rgba(100, 255, 218, 0.12);
  border-color: var(--console-cyan);
  color: var(--console-cyan);
  box-shadow: inset 0 -2px 0 rgba(100, 255, 218, 0.38);
}

.planet-console .btn-collect-all {
  align-self: stretch;
  min-height: 42px;
  padding: 0 14px;
  background: linear-gradient(180deg, rgba(240, 192, 64, 0.95), rgba(194, 139, 28, 0.95));
  border: 1px solid rgba(255, 218, 111, 0.75);
  border-radius: 8px;
  color: #111827;
  font-weight: 700;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.22);
}

.planet-console .btn-collect-all:hover {
  background: linear-gradient(180deg, rgba(255, 213, 84, 0.98), rgba(217, 156, 33, 0.98));
}

.planet-console-body {
  display: grid;
  grid-template-columns: minmax(420px, 1fr) minmax(300px, 360px);
  gap: 12px;
  align-items: start;
}

.map-stage {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 10px;
  background:
    linear-gradient(180deg, rgba(22, 33, 62, 0.86), rgba(9, 14, 27, 0.9));
  border: 1px solid var(--console-line);
  border-radius: 8px;
  overflow: hidden;
}

.map-stage-header {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: center;
  min-width: 0;
  padding: 2px 2px 8px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.07);
}

.map-stage-header > div:first-child {
  min-width: 0;
}

.map-stage-meta {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 6px;
  min-width: 0;
}

.map-stage-meta span {
  padding: 4px 7px;
  background: rgba(0, 0, 0, 0.22);
  border: 1px solid rgba(100, 255, 218, 0.13);
  border-radius: 6px;
  color: var(--text-secondary, #8892b0);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  white-space: nowrap;
}

.canvas-shell {
  display: grid;
  place-items: start center;
  min-width: 0;
  overflow: auto;
  padding: 10px;
  background:
    linear-gradient(rgba(100, 255, 218, 0.045) 1px, transparent 1px),
    linear-gradient(90deg, rgba(100, 255, 218, 0.045) 1px, transparent 1px),
    radial-gradient(circle at 50% 0%, rgba(74, 144, 226, 0.12), transparent 42%),
    #070b15;
  background-size: 28px 28px, 28px 28px, auto, auto;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 8px;
}

.planet-console .map-canvas {
  display: block;
  max-width: 100%;
  height: auto;
  background: #10192d;
  border: 1px solid rgba(100, 255, 218, 0.28);
  border-radius: 6px;
  box-shadow:
    0 0 0 1px rgba(0, 0, 0, 0.34),
    0 12px 34px rgba(0, 0, 0, 0.32);
}

.build-mode-cursor {
  cursor: crosshair;
}

.planet-console .build-mode-bar {
  display: grid;
  grid-template-columns: auto auto minmax(0, 1fr) auto auto;
  gap: 8px;
  align-items: center;
  min-width: 0;
  padding: 8px 10px;
  background: rgba(240, 192, 64, 0.1);
  border: 1px solid rgba(240, 192, 64, 0.35);
  border-radius: 8px;
}

.build-mode-icon {
  font-size: 18px;
}

.build-mode-text,
.build-mode-desc {
  color: var(--text-primary, #ecf0f1);
  font-size: 13px;
  min-width: 0;
}

.build-mode-desc {
  color: var(--text-secondary, #8892b0);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.build-mode-hint {
  color: var(--console-gold);
  font-size: 12px;
  white-space: nowrap;
}

.build-mode-exit {
  width: 28px;
  height: 28px;
  display: grid;
  place-items: center;
  background: rgba(0, 0, 0, 0.2);
  border: 1px solid rgba(240, 192, 64, 0.36);
  border-radius: 6px;
  color: var(--console-gold);
  cursor: pointer;
}

.planet-inspector {
  min-width: 0;
  width: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.inspector-section {
  min-width: 0;
  padding: 10px;
  background: var(--console-panel);
  border: 1px solid var(--console-line);
  border-radius: 8px;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.04);
}

.inspector-section-header {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 8px;
}

.planet-console .mineral-reserve-title {
  margin: 0;
  color: var(--text-primary, #ecf0f1);
  font-size: 14px;
}

.planet-console .mineral-reserve-empty,
.tile-info-empty .tile-pos {
  color: var(--text-dimmer, #888);
  font-size: 12px;
}

.planet-console .mineral-reserve-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.planet-console .mineral-reserve-row {
  gap: 5px;
  padding: 8px;
  background: rgba(0, 0, 0, 0.15);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 6px;
}

.planet-console .mineral-reserve-row:first-child {
  border-top: 1px solid rgba(255, 255, 255, 0.06);
  padding-top: 8px;
}

.planet-console .reserve-name,
.planet-console .reserve-value {
  font-size: 12px;
}

.planet-console .reserve-name {
  color: var(--text-primary, #ecf0f1);
  font-weight: 600;
}

.planet-console .reserve-value {
  color: var(--console-cyan);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
}

.reserve-meter {
  width: 100%;
  height: 5px;
  overflow: hidden;
  background: rgba(255, 255, 255, 0.08);
  border-radius: 999px;
}

.reserve-meter span {
  display: block;
  height: 100%;
  min-width: 2px;
  background: linear-gradient(90deg, var(--console-cyan), var(--console-gold));
  border-radius: inherit;
}

.planet-console .reserve-row-meta {
  color: var(--text-dimmer, #888);
}

.planet-console .tile-info {
  background: var(--console-panel);
}

.planet-console .tile-header {
  align-items: center;
  margin-bottom: 10px;
}

.tile-heading {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.planet-console .tile-icon {
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  flex: 0 0 34px;
  background: rgba(100, 255, 218, 0.1);
  border: 1px solid rgba(100, 255, 218, 0.2);
  border-radius: 8px;
  color: var(--console-cyan);
  font-size: 18px;
}

.planet-console .tile-name {
  color: var(--text-primary, #ecf0f1);
  font-size: 15px;
  font-weight: 700;
}

.planet-console .tile-pos {
  color: var(--text-secondary, #8892b0);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 12px;
}

.tile-stat-grid {
  display: grid;
  gap: 6px;
}

.tile-stat {
  padding: 7px 8px;
  background: var(--console-panel-soft);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 6px;
  color: var(--text-secondary, #8892b0);
  font-size: 12px;
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.planet-console .tile-resource,
.planet-console .tile-reserve {
  color: var(--text-primary, #ecf0f1);
}

.planet-console .tile-cooldown {
  color: var(--console-gold);
}

.planet-console .tile-status {
  padding: 8px;
  background: rgba(0, 0, 0, 0.18);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 6px;
  color: var(--text-dimmer, #888);
  font-style: normal;
}

.planet-console .building-info {
  margin-top: 8px;
  padding: 10px;
  background: rgba(100, 255, 218, 0.07);
  border: 1px solid rgba(100, 255, 218, 0.18);
  border-radius: 8px;
  color: var(--text-primary, #ecf0f1);
  gap: 8px;
}

.planet-console .building-header {
  gap: 8px;
  color: var(--text-primary, #ecf0f1);
}

.planet-console .building-hp {
  color: var(--color-success, #6bcb77);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
}

.planet-console .building-hp.damaged {
  color: var(--accent-orange, #ff9800);
}

.construction-progress,
.planet-console .efficiency-panel,
.planet-console .building-storage {
  padding: 8px;
  background: rgba(0, 0, 0, 0.18);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 6px;
}

.construction-label {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  color: var(--text-secondary, #8892b0);
  font-size: 12px;
  margin-bottom: 6px;
}

.construction-bar {
  height: 6px;
  overflow: hidden;
  background: rgba(255, 255, 255, 0.08);
  border-radius: 999px;
}

.construction-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--console-gold), var(--console-cyan));
}

.planet-console .eff-row,
.planet-console .storage-row,
.planet-console .production-item,
.planet-console .adjacency-bonus-item {
  min-width: 0;
  gap: 8px;
}

.planet-console .eff-label,
.planet-console .production-res,
.planet-console .storage-row span:first-child {
  color: var(--text-secondary, #8892b0);
}

.planet-console .eff-value,
.planet-console .storage-row span:last-child {
  color: var(--text-primary, #ecf0f1);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
}

.planet-console .eff-final .eff-value,
.planet-console .production-rate,
.planet-console .adjacency-bonus-value {
  color: var(--console-cyan);
}

.planet-console .adjacency-bonus-title,
.planet-console .production-title,
.planet-console .storage-title {
  color: var(--console-gold);
  font-size: 11px;
  margin-bottom: 5px;
}

.planet-console .adjacency-bonus-item,
.planet-console .production-item {
  padding: 6px 8px;
  background: rgba(0, 0, 0, 0.15);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-left: 2px solid rgba(100, 255, 218, 0.45);
  border-radius: 6px;
}

.adjacency-bonus-neighbor,
.adjacency-bonus-desc,
.production-res {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tile-actions {
  margin-top: 10px;
  gap: 6px;
}

.planet-console .btn {
  min-height: 30px;
  padding: 6px 10px;
  border: 1px solid transparent;
  border-radius: 6px;
  color: var(--text-primary, #ecf0f1);
  font-size: 12px;
  font-weight: 600;
}

.planet-console .btn:hover:not(:disabled) {
  opacity: 1;
  transform: translateY(-1px);
  filter: brightness(1.08);
}

.planet-console .btn:active:not(:disabled) {
  transform: translateY(0);
}

.planet-console .btn:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.planet-console .btn-move,
.planet-console .btn-collect,
.planet-console .btn-build {
  background: rgba(100, 255, 218, 0.12);
  border-color: rgba(100, 255, 218, 0.34);
  color: var(--console-cyan);
}

.planet-console .btn-destroy {
  background: rgba(255, 107, 107, 0.12);
  border-color: rgba(255, 107, 107, 0.36);
  color: var(--color-danger-light, #ff8080);
}

.planet-console .btn-repair,
.planet-console .btn-teleport {
  background: rgba(240, 192, 64, 0.12);
  border-color: rgba(240, 192, 64, 0.36);
  color: var(--console-gold);
}

.build-section {
  position: relative;
}

.planet-console .build-menu {
  left: auto;
  right: 0;
  bottom: calc(100% + 8px);
  min-width: min(320px, 82vw);
  max-height: 360px;
  overflow-y: auto;
  padding: 6px;
  background: #0d1426;
  border: 1px solid var(--console-line-strong);
  border-radius: 8px;
  box-shadow: 0 16px 44px rgba(0, 0, 0, 0.45);
}

.planet-console .build-option {
  display: grid;
  grid-template-columns: 22px minmax(70px, auto) minmax(0, 1fr);
  gap: 8px;
  align-items: center;
  min-width: 0;
  padding: 8px;
  border-radius: 6px;
}

.planet-console .build-option:hover {
  background: rgba(100, 255, 218, 0.1);
}

.build-opt-name,
.build-opt-desc {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.planet-console-legend {
  padding: 8px 10px;
  background: rgba(0, 0, 0, 0.16);
  border: 1px solid rgba(255, 255, 255, 0.07);
  border-radius: 8px;
}

.planet-console .legend-label {
  color: var(--text-secondary, #8892b0);
}

.confirm-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: grid;
  place-items: center;
  padding: 18px;
  background: rgba(0, 0, 0, 0.64);
}

.confirm-dialog {
  width: min(420px, 100%);
  background: #0d1426;
  border: 1px solid var(--console-line-strong);
  border-radius: 8px;
  box-shadow: 0 22px 70px rgba(0, 0, 0, 0.5);
  overflow: hidden;
}

.confirm-header,
.confirm-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px;
  background: rgba(255, 255, 255, 0.035);
}

.confirm-title {
  flex: 1;
  min-width: 0;
  color: var(--text-primary, #ecf0f1);
  font-weight: 700;
}

.confirm-close {
  width: 30px;
  height: 30px;
  display: grid;
  place-items: center;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 6px;
  color: var(--text-secondary, #8892b0);
  cursor: pointer;
}

.confirm-body {
  padding: 12px;
}

.confirm-pos,
.confirm-cost-title {
  color: var(--text-secondary, #8892b0);
  font-size: 13px;
}

.confirm-costs {
  display: grid;
  gap: 6px;
  margin-top: 10px;
}

.confirm-cost-item {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 7px 8px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 6px;
  color: var(--text-primary, #ecf0f1);
  font-size: 12px;
}

.confirm-cost-item.insufficient,
.cost-short {
  color: var(--color-danger-light, #ff8080);
}

.confirm-actions {
  justify-content: flex-end;
}

.btn-cancel-dlg {
  background: rgba(255, 255, 255, 0.06);
  border-color: rgba(255, 255, 255, 0.12);
}

.btn-confirm-dlg {
  background: rgba(240, 192, 64, 0.18);
  border-color: rgba(240, 192, 64, 0.45);
  color: var(--console-gold);
}

@media (max-width: 900px) {
  .planet-toolbar {
    flex-direction: column;
  }

  .planet-toolbar-main {
    grid-template-columns: 1fr;
  }

  .planet-console-body {
    grid-template-columns: 1fr;
  }

  .map-stage-header {
    align-items: flex-start;
    flex-direction: column;
  }

  .map-stage-meta {
    justify-content: flex-start;
  }

  .planet-inspector {
    width: 100%;
  }

  .planet-console .mineral-reserve-list {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  }

  .planet-console .build-mode-bar {
    grid-template-columns: auto minmax(0, 1fr) auto;
  }

  .build-mode-desc,
  .build-mode-hint {
    display: none;
  }

  .canvas-shell {
    place-items: start;
  }

  .map-content {
    flex-direction: column;
  }

  .map-board,
  .map-side-panel {
    width: 100%;
  }

  .map-side-panel {
    min-width: 0;
  }

  .mineral-reserve-list {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 0.5rem 0.75rem;
  }

  .mineral-reserve-row,
  .mineral-reserve-row:first-child {
    border-top: 1px solid rgba(255, 255, 255, 0.08);
    padding: 0.45rem 0;
  }
}

@media (max-width: 560px) {
  .planet-console {
    padding: 10px;
  }

  .planet-console .btn-collect-all {
    width: 100%;
  }

  .map-stage,
  .inspector-section {
    padding: 8px;
  }

  .planet-console .build-option {
    grid-template-columns: 22px minmax(0, 1fr);
  }

  .build-opt-desc {
    grid-column: 2;
  }

  .tile-actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .tile-actions .build-section,
  .tile-actions .build-section .btn {
    width: 100%;
  }
}
</style>
