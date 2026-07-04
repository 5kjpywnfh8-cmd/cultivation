<script setup lang="ts">
/**
 * 统计面板 UI
 *
 * 功能：
 * - 分类统计展示（游戏时长/击杀/采集/强化/无尽/成就）
 * - 击杀分类明细
 * - 品质装备统计
 * - 星球探索统计
 */

import { computed } from 'vue';

interface GameStats {
  totalOnlineSeconds: number;
  totalOfflineSeconds: number;
  totalStarCoinsEarned: number;
  totalSpiritStonesEarned: number;
  totalDaoYunEarned: number;
  totalGatherCount: number;
  totalProduceCount: number;
  totalCraftCount: number;
  totalAlchemyCount: number;
  totalEnhanceCount: number;
  highestEnhanceLevel: number;
  totalAffixCount: number;
  specialWeatherGatherCount: number;
  totalDungeonClears: number;
  learnedSkillCount: number;
  highestDamage: number;
  consecutiveLoginDays: number;
  skillKillCount: number;
  killByType: Record<string, number>;
  gameCompleted: boolean;
  noHitBossKills: number;
  speedKillBoss: number;
  fastestDungeonClear: number;
  uniqueEquipmentsCollected: number;
  qualityEquipments: Record<string, number>;
  setsCompleted: number;
  uniqueMaterialsCollected: number;
  totalAreasExplored: number;
  areasExploredPerPlanet: Record<string, number>;
  thunderSkillUses?: number;
}

const props = defineProps<{
  stats: GameStats;
  endlessHighestFloor?: number;
  endlessScore?: number;
  endlessTalentPoints?: number;
  endlessSpentTalentPoints?: number;
  endlessUnlockedSkills?: number;
  achievementProgress?: { completed: number; total: number };
  achievementPoints?: number;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
}>();

/** 格式化时间 */
function formatTime(seconds: number): string {
  if (seconds < 60) return `${seconds}秒`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}分钟`;
  if (seconds < 86400) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    return m > 0 ? `${h}小时${m}分钟` : `${h}小时`;
  }
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  return h > 0 ? `${d}天${h}小时` : `${d}天`;
}

/** 格式化大数字 */
function formatNumber(num: number): string {
  if (num >= 1e12) return (num / 1e12).toFixed(1) + 'T';
  if (num >= 1e9) return (num / 1e9).toFixed(1) + 'B';
  if (num >= 1e6) return (num / 1e6).toFixed(1) + 'M';
  if (num >= 1e3) return (num / 1e3).toFixed(1) + 'K';
  return num.toString();
}

/** 总击杀数 */
const totalKills = computed(() => {
  return Object.values(props.stats.killByType).reduce((sum, count) => sum + count, 0);
});

/** 击杀分类列表 */
const killTypeList = computed(() => {
  const entries = Object.entries(props.stats.killByType);
  if (entries.length === 0) return [];
  return entries
    .sort((a, b) => b[1] - a[1])
    .map(([type, count]) => ({ type, count }));
});

/** 成就完成率 */
const achievementRate = computed(() => {
  if (!props.achievementProgress) return '0%';
  const { completed, total } = props.achievementProgress;
  return total > 0 ? `${Math.round((completed / total) * 100)}%` : '0%';
});

/** 游戏时长统计 */
const timeStats = computed(() => [
  { icon: '⏱', label: '总在线时长', value: formatTime(props.stats.totalOnlineSeconds) },
  { icon: '😴', label: '总离线时长', value: formatTime(props.stats.totalOfflineSeconds) },
  { icon: '📅', label: '连续登录', value: `${props.stats.consecutiveLoginDays} 天` },
]);

/** 击杀统计 */
const combatStats = computed(() => [
  { icon: '⚔', label: '总击杀数', value: formatNumber(totalKills.value) },
  { icon: '💀', label: '技能击杀', value: formatNumber(props.stats.skillKillCount) },
  { icon: '🎯', label: '最高伤害', value: formatNumber(props.stats.highestDamage) },
  { icon: '🏆', label: '无伤Boss击杀', value: `${props.stats.noHitBossKills} 次` },
  { icon: '⚡', label: '速杀Boss', value: `${props.stats.speedKillBoss} 次` },
  { icon: '🏰', label: '副本通关', value: `${formatNumber(props.stats.totalDungeonClears)} 次` },
  { icon: '⚡', label: '最快副本通关', value: props.stats.fastestDungeonClear > 0 && props.stats.fastestDungeonClear < 999999 ? `${props.stats.fastestDungeonClear}秒` : '-' },
]);

/** 采集与生产统计 */
const gatherStats = computed(() => [
  { icon: '⛏', label: '总采集次数', value: formatNumber(props.stats.totalGatherCount) },
  { icon: '🌤', label: '特殊天气采集', value: `${props.stats.specialWeatherGatherCount} 次` },
  { icon: '🏭', label: '总生产次数', value: formatNumber(props.stats.totalProduceCount) },
  { icon: '⚔', label: '总打造次数', value: formatNumber(props.stats.totalCraftCount) },
  { icon: '💊', label: '总炼丹次数', value: formatNumber(props.stats.totalAlchemyCount) },
]);

/** 强化统计 */
const enhanceStats = computed(() => [
  { icon: '🔼', label: '总强化次数', value: formatNumber(props.stats.totalEnhanceCount) },
  { icon: '⏫', label: '最高强化等级', value: `+${props.stats.highestEnhanceLevel}` },
  { icon: '🏷', label: '总洗练次数', value: formatNumber(props.stats.totalAffixCount) },
]);

/** 收集统计 */
const collectStats = computed(() => [
  { icon: '📖', label: '已学功法数', value: `${props.stats.learnedSkillCount}` },
  { icon: '⚔', label: '收集装备种类', value: `${props.stats.uniqueEquipmentsCollected}` },
  { icon: '💎', label: '套装完成数', value: `${props.stats.setsCompleted}` },
  { icon: '🧪', label: '收集材料种类', value: `${props.stats.uniqueMaterialsCollected}` },
  { icon: '🌍', label: '探索区域数', value: `${props.stats.totalAreasExplored}` },
]);

/** 经济统计 */
const economyStats = computed(() => [
  { icon: '💰', label: '累计星币', value: formatNumber(props.stats.totalStarCoinsEarned) },
  { icon: '💎', label: '累计灵石', value: formatNumber(props.stats.totalSpiritStonesEarned) },
  { icon: '✨', label: '累计道韵', value: formatNumber(props.stats.totalDaoYunEarned) },
]);

/** 终局统计 */
const endgameStats = computed(() => {
  const items = [
    { icon: '🌀', label: '最高无尽层数', value: `${props.endlessHighestFloor ?? 0} 层` },
    { icon: '🏆', label: '成就完成率', value: achievementRate.value },
  ];
  if (props.stats.thunderSkillUses) {
    items.push({ icon: '⚡', label: '雷系技能使用', value: `${props.stats.thunderSkillUses} 次` });
  }
  if (props.stats.gameCompleted) {
    items.push({ icon: '👑', label: '通关状态', value: '已通关' });
  }
  return items;
});
</script>

<template>
  <Teleport to="body">
    <div class="stats-overlay" @click.self="emit('close')">
      <div class="stats-panel">
        <div class="stats-header">
          <h2>📊 统计</h2>
          <button class="btn-close" @click="emit('close')">×</button>
        </div>

        <div class="stats-body">
          <!-- 游戏时长 -->
          <div class="stats-section">
            <h3 class="section-title">⏱ 游戏时长</h3>
            <div class="section-grid">
              <div v-for="item in timeStats" :key="item.label" class="stat-item">
                <span class="stat-icon">{{ item.icon }}</span>
                <span class="stat-label">{{ item.label }}</span>
                <span class="stat-value">{{ item.value }}</span>
              </div>
            </div>
          </div>

          <!-- 击杀统计 -->
          <div class="stats-section">
            <h3 class="section-title">⚔ 击杀统计</h3>
            <div class="section-grid">
              <div v-for="item in combatStats" :key="item.label" class="stat-item">
                <span class="stat-icon">{{ item.icon }}</span>
                <span class="stat-label">{{ item.label }}</span>
                <span class="stat-value">{{ item.value }}</span>
              </div>
            </div>
            <!-- 击杀分类明细 -->
            <div v-if="killTypeList.length > 0" class="kill-breakdown">
              <span class="breakdown-title">击杀明细</span>
              <div class="breakdown-tags">
                <span v-for="entry in killTypeList" :key="entry.type" class="kill-tag">
                  {{ entry.type }} <span class="kill-count">{{ formatNumber(entry.count) }}</span>
                </span>
              </div>
            </div>
          </div>

          <!-- 采集与生产 -->
          <div class="stats-section">
            <h3 class="section-title">⛏ 采集与生产</h3>
            <div class="section-grid">
              <div v-for="item in gatherStats" :key="item.label" class="stat-item">
                <span class="stat-icon">{{ item.icon }}</span>
                <span class="stat-label">{{ item.label }}</span>
                <span class="stat-value">{{ item.value }}</span>
              </div>
            </div>
          </div>

          <!-- 强化统计 -->
          <div class="stats-section">
            <h3 class="section-title">🔼 强化统计</h3>
            <div class="section-grid">
              <div v-for="item in enhanceStats" :key="item.label" class="stat-item">
                <span class="stat-icon">{{ item.icon }}</span>
                <span class="stat-label">{{ item.label }}</span>
                <span class="stat-value">{{ item.value }}</span>
              </div>
            </div>
          </div>

          <!-- 收集统计 -->
          <div class="stats-section">
            <h3 class="section-title">📖 收集统计</h3>
            <div class="section-grid">
              <div v-for="item in collectStats" :key="item.label" class="stat-item">
                <span class="stat-icon">{{ item.icon }}</span>
                <span class="stat-label">{{ item.label }}</span>
                <span class="stat-value">{{ item.value }}</span>
              </div>
            </div>
          </div>

          <!-- 经济统计 -->
          <div class="stats-section">
            <h3 class="section-title">💰 经济统计</h3>
            <div class="section-grid">
              <div v-for="item in economyStats" :key="item.label" class="stat-item">
                <span class="stat-icon">{{ item.icon }}</span>
                <span class="stat-label">{{ item.label }}</span>
                <span class="stat-value">{{ item.value }}</span>
              </div>
            </div>
          </div>

          <!-- 终局统计 -->
          <div class="stats-section">
            <h3 class="section-title">🌀 终局统计</h3>
            <div class="section-grid">
              <div v-for="item in endgameStats" :key="item.label" class="stat-item">
                <span class="stat-icon">{{ item.icon }}</span>
                <span class="stat-label">{{ item.label }}</span>
                <span class="stat-value">{{ item.value }}</span>
              </div>
            </div>
          </div>

          <!-- 品质装备统计 -->
          <div v-if="Object.keys(stats.qualityEquipments).length > 0" class="stats-section">
            <h3 class="section-title">💎 品质装备统计</h3>
            <div class="tag-grid">
              <span v-for="(count, quality) in stats.qualityEquipments" :key="quality" class="quality-tag">
                {{ quality }} <span class="tag-count">{{ count }}</span>
              </span>
            </div>
          </div>

          <!-- 星球探索统计 -->
          <div v-if="Object.keys(stats.areasExploredPerPlanet).length > 0" class="stats-section">
            <h3 class="section-title">🌍 星球探索统计</h3>
            <div class="tag-grid">
              <span v-for="(count, planet) in stats.areasExploredPerPlanet" :key="planet" class="planet-tag">
                {{ planet }} <span class="tag-count">{{ count }} 区域</span>
              </span>
            </div>
          </div>
        </div>

        <div class="stats-footer">
          <button class="btn btn-primary" @click="emit('close')">关闭</button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.stats-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.8);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.stats-panel {
  background: var(--bg-body);
  border: 2px solid var(--border-subtle);
  border-radius: 12px;
  width: 90%;
  max-width: 640px;
  max-height: 85vh;
  display: flex;
  flex-direction: column;
}

.stats-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 1.25rem;
  border-bottom: 1px solid var(--border-subtle);
  flex-shrink: 0;
}

.stats-header h2 {
  margin: 0;
  color: var(--color-gold);
  font-size: 1.1rem;
}

.btn-close {
  background: none;
  border: none;
  color: var(--text-dimmer);
  font-size: 1.5rem;
  cursor: pointer;
  line-height: 1;
  padding: 0.25rem;
}

.btn-close:hover {
  color: #fff;
}

.stats-body {
  flex: 1;
  overflow-y: auto;
  padding: 0.75rem 1.25rem;
}

.stats-section {
  margin-bottom: 1rem;
}

.stats-section:last-child {
  margin-bottom: 0;
}

.section-title {
  color: var(--color-gold);
  font-size: 0.85rem;
  margin: 0 0 0.5rem;
  padding-bottom: 0.3rem;
  border-bottom: 1px solid rgba(255, 215, 0, 0.15);
}

.section-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 0.4rem;
}

.stat-item {
  display: flex;
  gap: 0.5rem;
  align-items: center;
  padding: 0.35rem 0.5rem;
  background: rgba(255, 255, 255, 0.03);
  border-radius: 4px;
}

.stat-icon {
  font-size: 0.9rem;
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 215, 0, 0.1);
  border-radius: 4px;
  flex-shrink: 0;
}

.stat-label {
  color: var(--text-dimmer);
  font-size: 0.8rem;
  flex: 1;
  min-width: 0;
}

.stat-value {
  color: #fff;
  font-weight: 600;
  font-size: 0.85rem;
  flex-shrink: 0;
}

/* 击杀明细 */
.kill-breakdown {
  margin-top: 0.5rem;
  padding: 0.5rem;
  background: rgba(255, 255, 255, 0.02);
  border-radius: 4px;
}

.breakdown-title {
  color: var(--text-dimmer);
  font-size: 0.75rem;
  display: block;
  margin-bottom: 0.4rem;
}

.breakdown-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.kill-tag {
  display: inline-flex;
  gap: 0.3rem;
  align-items: center;
  padding: 0.2rem 0.5rem;
  background: rgba(220, 53, 69, 0.12);
  border: 1px solid rgba(220, 53, 69, 0.25);
  border-radius: 3px;
  font-size: 0.75rem;
  color: var(--text-dim);
}

.kill-count {
  color: var(--color-danger);
  font-weight: 600;
}

/* 标签网格 */
.tag-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.quality-tag,
.planet-tag {
  display: inline-flex;
  gap: 0.3rem;
  align-items: center;
  padding: 0.25rem 0.6rem;
  background: rgba(255, 255, 255, 0.05);
  border-radius: 4px;
  font-size: 0.8rem;
  color: var(--text-dim);
}

.tag-count {
  color: var(--color-gold);
  font-weight: 600;
}

.stats-footer {
  padding: 0.75rem 1.25rem;
  border-top: 1px solid var(--border-subtle);
  display: flex;
  justify-content: flex-end;
  flex-shrink: 0;
}

.btn {
  padding: 0.4rem 1.5rem;
  border: none;
  border-radius: 6px;
  cursor: pointer;
  font-size: 0.85rem;
  transition: all 0.2s;
}

.btn-primary {
  background: var(--color-gold);
  color: #000;
  font-weight: 600;
}

.btn-primary:hover {
  background: var(--color-gold-bright);
}

/* 移动端适配 */
@media (max-width: 480px) {
  .stats-panel {
    width: 95%;
    max-height: 90vh;
  }

  .section-grid {
    grid-template-columns: 1fr;
  }

  .stat-item {
    padding: 0.3rem 0.4rem;
  }
}
</style>
