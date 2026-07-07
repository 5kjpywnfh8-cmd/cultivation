<script setup lang="ts">
/**
 * 技能 UI 面板
 *
 * 技能栏（主动技能图标+冷却转圈）、被动技能列表、技能详情（倍率/冷却/特效）、技能槽位管理。
 */
import { computed, ref, onMounted, onUnmounted } from 'vue';
import type { PlayerState } from '../core/GameState';
import type { SkillSystem } from '../systems/SkillSystem';

const props = defineProps<{
  state: PlayerState;
  skillSystem: SkillSystem;
}>();

const emit = defineEmits<{
  learn: [skillId: string];
  use: [skillId: string];
  train: [skillId: string];
}>();

const now = ref(Date.now());
let timer: ReturnType<typeof setInterval> | null = null;
onMounted(() => { timer = setInterval(() => { now.value = Date.now(); }, 200); });
onUnmounted(() => { if (timer) clearInterval(timer); });

const skillList = computed(() => props.skillSystem.getSkillList());

const activeSkills = computed(() => skillList.value.filter(s => s.type === 'active'));
const passiveSkills = computed(() => skillList.value.filter(s => s.type === 'passive'));

const selectedSkill = ref<string | null>(null);

const selectedConfig = computed(() => {
  if (!selectedSkill.value) return null;
  return skillList.value.find(s => s.id === selectedSkill.value) ?? null;
});

const trainingInfo = computed(() => {
  if (!selectedSkill.value) return null;
  return props.skillSystem.getTrainingInfo(selectedSkill.value);
});

function formatCd(seconds: number): string {
  if (seconds <= 0) return '就绪';
  return seconds.toFixed(1) + 's';
}
</script>

<template>
  <div class="panel skill-panel">
    <h2>⚔ 技能</h2>

    <!-- 主动技能栏 -->
    <div class="section">
      <div class="section-title">主动技能</div>
      <div class="skill-bar">
        <div
          v-for="skill in activeSkills"
          :key="skill.id"
          class="skill-slot"
          :class="{ onCooldown: skill.cooldownRemaining > 0, learned: skill.learned }"
          @click="selectedSkill = skill.id"
        >
          <div class="skill-icon">{{ skill.learned ? '⚔' : skill.hasBook ? '📖' : '🔒' }}</div>
          <div v-if="skill.cooldownRemaining > 0" class="cd-overlay">
            {{ formatCd(skill.cooldownRemaining) }}
          </div>
          <div class="skill-name-sm">{{ skill.name }}</div>
        </div>
      </div>
    </div>

    <!-- 被动技能列表 -->
    <div class="section">
      <div class="section-title">被动技能</div>
      <div class="passive-list">
        <div
          v-for="skill in passiveSkills"
          :key="skill.id"
          class="passive-item"
          :class="{ learned: skill.learned }"
          @click="selectedSkill = skill.id"
        >
          <span class="passive-icon">{{ skill.learned ? '✨' : '🔒' }}</span>
          <span class="passive-name">{{ skill.name }}</span>
          <span class="passive-status">{{ skill.learned ? '已习得' : '未习得' }}</span>
        </div>
      </div>
    </div>

    <!-- 技能详情 -->
    <div v-if="selectedConfig" class="skill-detail">
      <div class="detail-header">
        <span class="detail-name">{{ selectedConfig.name }}</span>
        <span class="detail-type">{{ selectedConfig.type === 'active' ? '主动' : '被动' }}</span>
        <span v-if="selectedConfig.learned" class="detail-level">Lv.{{ selectedConfig.evolutionLevel }}</span>
      </div>
      <div class="detail-desc">{{ selectedConfig.description }}</div>
      <div class="detail-stats">
        <div v-if="selectedConfig.damageMultiplier > 0" class="stat-row">
          <span class="stat-label">伤害倍率</span>
          <span class="stat-value">{{ (selectedConfig.damageMultiplier * 100).toFixed(0) }}%</span>
        </div>
        <div v-if="selectedConfig.cooldown > 0" class="stat-row">
          <span class="stat-label">冷却时间</span>
          <span class="stat-value">{{ selectedConfig.cooldown }}秒</span>
        </div>
        <div v-if="selectedConfig.effects" v-for="(value, key) in selectedConfig.effects" :key="key" class="stat-row">
          <span class="stat-label">{{ key }}</span>
          <span class="stat-value">{{ typeof value === 'number' && value < 1 ? (value * 100).toFixed(0) + '%' : value }}</span>
        </div>
        <div v-if="selectedConfig.learned && trainingInfo" class="stat-row">
          <span class="stat-label">修炼进度</span>
          <span class="stat-value">{{ trainingInfo.fragments }} / {{ trainingInfo.required }} 残页</span>
        </div>
      </div>
      <div class="detail-actions">
        <!-- 未学习：检查是否有秘籍 -->
        <button
          v-if="!selectedConfig.learned && selectedConfig.hasBook"
          class="btn btn-learn"
          @click="emit('learn', selectedConfig.id)"
        >
          📖 学习（消耗秘籍）
        </button>
        <span v-else-if="!selectedConfig.learned && !selectedConfig.hasBook" class="hint-text">
          🔒 需通过科技树、掉落或道韵殿获取
        </span>
        <!-- 已学习：修炼 + 释放 -->
        <button
          v-if="selectedConfig.learned && trainingInfo?.canTrain"
          class="btn btn-train"
          @click="emit('train', selectedConfig.id)"
        >
          🧘 修炼（消耗{{ trainingInfo?.required }}残页）
        </button>
        <span v-else-if="selectedConfig.learned && trainingInfo && trainingInfo.level >= trainingInfo.maxLevel" class="hint-text">
          ✅ 已修炼圆满
        </span>
        <button
          v-if="selectedConfig.learned && selectedConfig.type === 'active' && selectedConfig.cooldownRemaining <= 0"
          class="btn btn-use"
          @click="emit('use', selectedConfig.id)"
        >
          ⚡ 释放
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.skill-panel { padding: 16px; }
.section { margin-bottom: 20px; }
.section-title { font-size: 14px; color: var(--text-dim); margin-bottom: 10px; border-bottom: 1px solid var(--border-subtle); padding-bottom: 6px; }
.skill-bar { display: flex; gap: 12px; flex-wrap: wrap; }
.skill-slot { width: 72px; text-align: center; cursor: pointer; position: relative; }
.skill-slot:not(.learned) { opacity: 0.4; }
.skill-icon { width: 48px; height: 48px; background: var(--bg-card-alt); border: 2px solid var(--border-strong); border-radius: 8px; display: flex; align-items: center; justify-content: center; font-size: 20px; margin: 0 auto 4px; }
.skill-slot.learned .skill-icon { border-color: var(--btn-primary-hover); }
.skill-slot.onCooldown .skill-icon { border-color: var(--text-dimmest); }
.cd-overlay { position: absolute; top: 0; left: 50%; transform: translateX(-50%); width: 48px; height: 48px; background: rgba(0,0,0,0.7); border-radius: 8px; display: flex; align-items: center; justify-content: center; font-size: 12px; color: var(--quality-mythic); }
.skill-name-sm { font-size: 11px; color: var(--text-dim); }
.passive-list { display: flex; flex-direction: column; gap: 6px; }
.passive-item { display: flex; align-items: center; gap: 8px; padding: 8px 12px; background: var(--bg-body); border-radius: 6px; cursor: pointer; }
.passive-item:not(.learned) { opacity: 0.5; }
.passive-item.learned { border-left: 3px solid var(--color-success); }
.passive-icon { font-size: 16px; }
.passive-name { flex: 1; font-size: 14px; }
.passive-status { font-size: 12px; color: var(--text-dimmer); }
.skill-detail { background: var(--bg-info); border: 1px solid var(--btn-primary-hover); border-radius: 8px; padding: 16px; margin-top: 16px; }
.detail-header { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.detail-name { font-size: 16px; font-weight: 600; }
.detail-type { font-size: 12px; color: var(--accent-blue-light); background: var(--btn-primary); padding: 2px 8px; border-radius: 4px; }
.detail-level { font-size: 12px; color: var(--color-gold-warm); background: var(--bg-gold); padding: 2px 8px; border-radius: 4px; }
.detail-desc { font-size: 13px; color: var(--text-dim); margin-bottom: 12px; }
.detail-stats { margin-bottom: 12px; }
.stat-row { display: flex; justify-content: space-between; padding: 4px 0; font-size: 13px; }
.stat-label { color: var(--text-dimmer); }
.stat-value { color: var(--text-light); }
.detail-actions { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.hint-text { font-size: 13px; color: var(--text-dimmer); }
.btn { padding: 6px 14px; border: none; border-radius: 4px; cursor: pointer; font-size: 13px; }
.btn-learn { background: var(--btn-primary); color: #fff; }
.btn-learn:hover { background: var(--btn-primary-hover); }
.btn-train { background: var(--btn-green); color: #fff; }
.btn-train:hover { background: var(--btn-green-hover); }
.btn-use { background: var(--color-gold-warm); color: var(--bg-body); font-weight: 600; }
.btn-use:hover { background: var(--color-gold-hover); }
</style>
