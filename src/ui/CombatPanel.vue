<script setup lang="ts">
/**
 * 战斗 UI 面板
 *
 * 显示玩家/怪物血条、战斗日志、自动战斗开关、Boss挑战入口。
 * 设计参考：06-战斗与Boss系统.md
 */
import { computed, ref } from 'vue';
import type { PlayerState } from '../core/GameState';
import type { CombatSystem, CombatResult } from '../systems/CombatSystem';
import type { EquipmentSystem } from '../systems/EquipmentSystem';
import { displayValue } from '../utils/ScientificNumber';

const props = defineProps<{
  state: PlayerState;
  combatSystem: CombatSystem;
  equipmentSystem: EquipmentSystem;
  /** Boss模板配置（从monster-templates.json传入） */
  bossTemplates?: Record<string, { id: string; name: string; planet: string; stats?: { attack: number; defense: number; hp: number }; unlockCondition?: { level: number } }>;
}>();

defineEmits<{
  challengeBoss: [bossId: string];
}>();

const lastResult = ref<CombatResult | null>(null);

const autoCombat = computed(() => props.combatSystem.autoCombatEnabled);

/** 最近战斗的怪物信息（含名称和血量） */
const lastMonster = computed(() => props.combatSystem.lastCombatMonster);

/** 当前倍速，同步到 state.settings */
const combatSpeed = computed(() => props.state.settings.combatSpeed ?? 1);
const maxSpeed = computed(() => {
  if (props.state.realm.level >= 21) return 3; // 金丹期解锁3x
  if (props.state.realm.level >= 11) return 2; // 筑基期解锁2x
  return 1;
});
/** 各倍速的解锁提示 */
const speedUnlocks: Record<number, string> = {
  2: '筑基期解锁',
  3: '金丹期解锁',
};

const playerHpPct = computed(() => {
  const { currentHp, hp } = props.state.stats;
  if (hp <= 0) return 0;
  return Math.max(0, Math.min(100, (currentHp / hp) * 100));
});

function toggleAutoCombat() {
  props.combatSystem.autoCombatEnabled = !props.combatSystem.autoCombatEnabled;
}

function setSpeed(s: number) {
  if (s > maxSpeed.value) return;
  props.state.settings.combatSpeed = s as 1 | 2 | 3;
}

function handleChallengeBoss(bossId: string) {
  const result = props.combatSystem.challengeBoss(bossId);
  if (result) {
    lastResult.value = result;
  }
}

const bossList = computed(() => {
  const planetId = props.state.combat.currentPlanet;
  const bosses: { id: string; name: string; available: boolean; cooldown: number; kills: number; recommendedPower: number }[] = [];

  // 从配置中获取当前星球的Boss
  if (props.bossTemplates) {
    for (const [bossId, boss] of Object.entries(props.bossTemplates)) {
      if (boss.planet !== planetId) continue;

      // 检查解锁条件
      if (boss.unlockCondition && props.state.realm.level < boss.unlockCondition.level) continue;

      const status = props.combatSystem.getBossStatus(bossId);
      bosses.push({
        id: bossId,
        name: boss.name,
        available: status.available,
        cooldown: status.cooldownRemaining,
        kills: status.killCount,
        recommendedPower: getBossRecommendedPower(boss),
      });
    }
  }

  return bosses;
});

const currentPower = computed(() => props.equipmentSystem.getTotalPower().total);

const recentDrops = computed(() => props.state.combat.lastDropItems ?? []);

function getBossRecommendedPower(boss: { stats?: { attack: number; defense: number; hp: number }; unlockCondition?: { level: number } }): number {
  if (!boss.stats) return (boss.unlockCondition?.level ?? 1) * 1000;
  const bossPower = boss.stats.attack * 10 + boss.stats.defense * 5 + boss.stats.hp;
  return Math.ceil(bossPower * 0.5);
}
</script>

<template>
  <div class="combat-panel">
    <!-- 战斗状态（玩家 vs 怪物） -->
    <div class="combat-status">
      <div class="combatant">
        <div class="hp-bar">
          <div class="hp-label">
            <span>玩家</span>
            <span>{{ displayValue(state.stats.currentHp) }} / {{ displayValue(state.stats.hp) }}</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill hp-fill" :style="{ width: playerHpPct + '%' }"></div>
          </div>
        </div>
      </div>
      <div class="vs-divider">VS</div>
      <div class="combatant">
        <div class="hp-bar">
          <div class="hp-label">
            <span>{{ lastMonster ? lastMonster.name : '等待挑战...' }}</span>
            <span v-if="lastMonster">{{ lastMonster.currentHp > 0 ? displayValue(lastMonster.currentHp) + ' / ' + displayValue(lastMonster.maxHp) : '已击败' }}</span>
          </div>
          <div class="bar-track">
            <div
              class="bar-fill monster-fill"
              :style="{ width: lastMonster ? (lastMonster.currentHp / lastMonster.maxHp * 100) + '%' : '0%' }"
            ></div>
          </div>
        </div>
      </div>
    </div>

    <!-- 自动战斗开关 + 倍速 -->
    <div class="combat-controls">
      <label class="auto-combat-label">
        <input type="checkbox" :checked="autoCombat" @change="toggleAutoCombat" />
        自动战斗
      </label>
      <div class="speed-group">
        <span class="speed-label">倍速</span>
        <button
          v-for="s in [1, 2, 3]"
          :key="s"
          class="speed-btn"
          :class="{ active: combatSpeed === s, locked: s > maxSpeed }"
          :disabled="s > maxSpeed"
          :title="s > maxSpeed ? speedUnlocks[s] : `${s}倍速`"
          @click="setSpeed(s)"
        >
          {{ s }}x
          <span v-if="s > maxSpeed" class="lock-icon">🔒</span>
        </button>
      </div>
    </div>

    <!-- Boss挑战 -->
    <div class="boss-section" v-if="bossList.length > 0">
      <h3>Boss挑战</h3>
      <div class="boss-list">
        <div
          v-for="boss in bossList"
          :key="boss.id"
          class="boss-item"
        >
          <div class="boss-info">
            <span class="boss-name">{{ boss.name }}</span>
            <span class="boss-kills">击杀: {{ boss.kills }}</span>
            <span class="power-compare">
              当前战力 {{ displayValue(currentPower) }} / 推荐战力 {{ displayValue(boss.recommendedPower) }}
            </span>
          </div>
          <button
            class="btn btn-boss"
            :disabled="!boss.available"
            @click="handleChallengeBoss(boss.id)"
          >
            {{ boss.available ? '挑战' : `${Math.ceil(boss.cooldown)}秒` }}
          </button>
        </div>
      </div>
    </div>

    <section class="drop-log-section">
      <div class="drop-log-header">
        <h3>掉落日志</h3>
        <span>{{ recentDrops.length > 0 ? `最近 ${recentDrops.length} 项` : '等待战斗掉落' }}</span>
      </div>
      <div v-if="recentDrops.length > 0" class="drop-log-list">
        <div
          v-for="item in recentDrops"
          :key="`${item.itemId}-${item.quantity}`"
          class="drop-log-item"
        >
          <span class="drop-log-name">{{ item.itemName }}</span>
          <span class="drop-log-amount">×{{ displayValue(item.quantity) }}</span>
        </div>
      </div>
      <div v-else class="drop-log-empty">
        暂无掉落
      </div>
    </section>

    <!-- 战斗结果 -->
    <div v-if="lastResult" class="combat-result" :class="lastResult.victory ? 'victory' : 'defeat'">
      <h3>{{ lastResult.victory ? '胜利！' : '失败...' }}</h3>
      <div class="result-details">
        <span>造成伤害: {{ displayValue(lastResult.damageDealt) }}</span>
        <span>承受伤害: {{ displayValue(lastResult.damageTaken) }}</span>
        <span>耗时: {{ lastResult.duration.toFixed(1) }}秒</span>
      </div>
      <div v-if="Object.keys(lastResult.drops).length > 0" class="result-drops">
        <span>获得: </span>
        <span v-for="(amount, itemId) in lastResult.drops" :key="itemId">
          {{ itemId }}×{{ amount }}
        </span>
      </div>
    </div>

  </div>
</template>

<style scoped>
.combat-panel {
  padding: 16px;
  max-width: 600px;
  margin: 0 auto;
}

.player-status {
  margin-bottom: 16px;
}

.combat-status {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
  padding: 12px;
  background: var(--bg-body);
  border-radius: 8px;
}

.combatant {
  flex: 1;
}

.vs-divider {
  font-size: 18px;
  font-weight: bold;
  color: var(--color-warning);
  min-width: 30px;
  text-align: center;
}

.monster-fill {
  background: linear-gradient(90deg, var(--quality-mythic), var(--color-danger-light));
}

.hp-label {
  display: flex;
  justify-content: space-between;
  font-size: 14px;
  color: var(--text-light);
  margin-bottom: 6px;
}

.bar-track {
  height: 16px;
  background: var(--border-default);
  border-radius: 8px;
  overflow: hidden;
}

.bar-fill {
  height: 100%;
  border-radius: 8px;
  transition: width 0.2s;
}

.hp-fill {
  background: linear-gradient(90deg, var(--color-danger), var(--quality-mythic));
}

.combat-controls {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
}

.auto-combat-label {
  font-size: 14px;
  color: var(--text-light);
  display: flex;
  align-items: center;
  gap: 6px;
}

.speed-group {
  display: flex;
  align-items: center;
  gap: 4px;
}

.speed-label {
  font-size: 13px;
  color: var(--text-secondary);
  margin-right: 4px;
}

.speed-btn {
  padding: 4px 10px;
  background: var(--bg-card);
  border: 1px solid var(--border-default);
  border-radius: 4px;
  color: var(--text-secondary);
  cursor: pointer;
  font-size: 13px;
  transition: all 0.15s;
  position: relative;
}

.speed-btn:hover:not(:disabled) {
  background: var(--bg-info-strong);
}

.speed-btn.active {
  background: var(--bg-success-strong);
  border-color: var(--accent-cyan);
  color: var(--accent-cyan);
}

.speed-btn.locked {
  opacity: 0.4;
  cursor: not-allowed;
}

.lock-icon {
  font-size: 10px;
  margin-left: 2px;
}

.boss-section h3,
.combat-log h3,
.drop-log-section h3 {
  font-size: 16px;
  color: var(--text-light);
  margin-bottom: 10px;
}

.boss-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 16px;
}

.boss-item {
  background: var(--bg-card);
  padding: 12px;
  border-radius: 8px;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.boss-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.boss-name {
  font-size: 16px;
  color: var(--accent-orange);
  font-weight: bold;
}

.boss-kills {
  font-size: 12px;
  color: var(--text-secondary);
}

.power-compare {
  font-size: 12px;
  color: var(--accent-cyan);
}

.drop-log-section {
  margin-bottom: 16px;
  padding: 12px;
  background: var(--bg-card);
  border: 1px solid var(--border-default);
  border-radius: 8px;
}

.drop-log-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
}

.drop-log-header h3 {
  margin: 0;
}

.drop-log-header span {
  color: var(--text-secondary);
  font-size: 12px;
}

.drop-log-list {
  display: grid;
  gap: 6px;
}

.drop-log-item {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  background: var(--bg-body);
  border: 1px solid var(--border-default);
  border-radius: 6px;
}

.drop-log-name {
  min-width: 0;
  color: var(--text-light);
  font-size: 13px;
  overflow-wrap: anywhere;
}

.drop-log-amount {
  color: var(--accent-gold);
  font-size: 13px;
  font-weight: 700;
}

.drop-log-empty {
  padding: 12px;
  color: var(--text-secondary);
  background: var(--bg-body);
  border: 1px dashed var(--border-default);
  border-radius: 6px;
  text-align: center;
  font-size: 13px;
}

.btn-boss {
  padding: 8px 20px;
  background: var(--bg-danger-strong);
  border: 1px solid var(--color-danger);
  border-radius: 6px;
  color: var(--color-danger);
  cursor: pointer;
  font-size: 14px;
}

.btn-boss:hover:not(:disabled) {
  background: var(--bg-danger-stronger);
}

.btn-boss:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.combat-result {
  padding: 14px;
  border-radius: 8px;
  margin-bottom: 16px;
}

.combat-result.victory {
  background: var(--bg-success);
  border: 1px solid var(--color-success);
}

.combat-result.defeat {
  background: var(--bg-danger);
  border: 1px solid var(--color-danger);
}

.combat-result h3 {
  font-size: 18px;
  margin-bottom: 8px;
}

.combat-result.victory h3 {
  color: var(--color-success);
}

.combat-result.defeat h3 {
  color: var(--color-danger);
}

.result-details {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  font-size: 14px;
  color: var(--text-light);
  margin-bottom: 6px;
}

.result-drops {
  font-size: 14px;
  color: var(--color-warning);
}

</style>
