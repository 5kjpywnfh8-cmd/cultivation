<script setup lang="ts">
/**
 * 游戏设置面板
 *
 * 功能：
 * - 音频设置（BGM/音效音量）
 * - 战斗设置（自动战斗策略选择）
 * - 通知设置（成就/天气/入侵提醒开关）
 * - 显示设置（数值格式/动画开关）
 * - 存档设置（自动存档间隔）
 * - 辅助功能（色盲模式/字体大小）
 */

import { ref } from 'vue';

interface Settings {
  audio: {
    bgmVolume: number;
    sfxVolume: number;
    bgmEnabled: boolean;
    sfxEnabled: boolean;
  };
  combat: {
    autoCombat: boolean;
    autoBossChallenge: boolean;
    combatSpeed: 1 | 2 | 3;
    hpPotionThreshold: number;
    autoUseBuffs: boolean;
  };
  notifications: {
    achievementNotify: boolean;
    weatherNotify: boolean;
    invasionNotify: boolean;
    dailyQuestNotify: boolean;
  };
  display: {
    showDamageNumbers: boolean;
    compactNumbers: boolean;
    showAnimations: boolean;
    colorBlindMode: 'none' | 'protanopia' | 'deuteranopia' | 'tritanopia';
    fontSize: 'small' | 'medium' | 'large';
  };
  save: {
    autoSaveInterval: number; // 分钟
    autoSaveEnabled: boolean;
  };
}

const props = defineProps<{
  settings: Settings;
}>();

const emit = defineEmits<{
  (e: 'update', settings: Settings): void;
  (e: 'close'): void;
}>();

const localSettings = ref<Settings>(JSON.parse(JSON.stringify(props.settings)));

const activeTab = ref<'audio' | 'combat' | 'notifications' | 'display' | 'save'>('audio');

/** 保存设置 */
function saveSettings() {
  emit('update', localSettings.value);
  emit('close');
}

/** 重置为默认设置 */
function resetToDefault() {
  localSettings.value = {
    audio: { bgmVolume: 0.5, sfxVolume: 0.8, bgmEnabled: true, sfxEnabled: true },
    combat: { autoCombat: false, autoBossChallenge: false, combatSpeed: 1, hpPotionThreshold: 0.3, autoUseBuffs: false },
    notifications: { achievementNotify: true, weatherNotify: true, invasionNotify: true, dailyQuestNotify: true },
    display: { showDamageNumbers: true, compactNumbers: true, showAnimations: true, colorBlindMode: 'none', fontSize: 'medium' },
    save: { autoSaveInterval: 5, autoSaveEnabled: true },
  };
}
</script>

<template>
  <Teleport to="body">
    <div class="settings-overlay" @click.self="emit('close')">
      <div class="settings-panel">
        <div class="settings-header">
          <h2>⚙ 设置</h2>
          <button class="btn-close" @click="emit('close')">×</button>
        </div>

        <!-- 标签页 -->
        <div class="settings-tabs">
          <button
            v-for="tab in (['audio', 'combat', 'notifications', 'display', 'save'] as const)"
            :key="tab"
            class="tab-btn"
            :class="{ active: activeTab === tab }"
            @click="activeTab = tab"
          >
            {{ tab === 'audio' ? '🔊 音频' : tab === 'combat' ? '⚔ 战斗' : tab === 'notifications' ? '🔔 通知' : tab === 'display' ? '🖥 显示' : '💾 存档' }}
          </button>
        </div>

        <!-- 音频设置 -->
        <div v-if="activeTab === 'audio'" class="settings-content">
          <div class="setting-item">
            <div class="setting-label">
              <span>🎵 BGM 音量</span>
              <span class="setting-value">{{ Math.round(localSettings.audio.bgmVolume * 100) }}%</span>
            </div>
            <input
              type="range"
              v-model.number="localSettings.audio.bgmVolume"
              min="0"
              max="1"
              step="0.01"
              class="slider"
            />
          </div>

          <div class="setting-item">
            <div class="setting-label">
              <span>🔊 音效音量</span>
              <span class="setting-value">{{ Math.round(localSettings.audio.sfxVolume * 100) }}%</span>
            </div>
            <input
              type="range"
              v-model.number="localSettings.audio.sfxVolume"
              min="0"
              max="1"
              step="0.01"
              class="slider"
            />
          </div>

          <div class="setting-item">
            <div class="setting-label">
              <span>BGM 开关</span>
            </div>
            <label class="toggle">
              <input type="checkbox" v-model="localSettings.audio.bgmEnabled" />
              <span class="toggle-slider"></span>
            </label>
          </div>

          <div class="setting-item">
            <div class="setting-label">
              <span>音效开关</span>
            </div>
            <label class="toggle">
              <input type="checkbox" v-model="localSettings.audio.sfxEnabled" />
              <span class="toggle-slider"></span>
            </label>
          </div>
        </div>

        <!-- 战斗设置 -->
        <div v-if="activeTab === 'combat'" class="settings-content">
          <div class="setting-item">
            <div class="setting-label">
              <span>自动战斗</span>
            </div>
            <label class="toggle">
              <input type="checkbox" v-model="localSettings.combat.autoCombat" />
              <span class="toggle-slider"></span>
            </label>
          </div>

          <div class="setting-item">
            <div class="setting-label">
              <span>自动挑战Boss</span>
            </div>
            <label class="toggle">
              <input type="checkbox" v-model="localSettings.combat.autoBossChallenge" />
              <span class="toggle-slider"></span>
            </label>
          </div>

          <div class="setting-item">
            <div class="setting-label">
              <span>战斗速度</span>
              <span class="setting-value">{{ localSettings.combat.combatSpeed }}x</span>
            </div>
            <div class="speed-buttons">
              <button
                v-for="speed in [1, 2, 3]"
                :key="speed"
                class="speed-btn"
                :class="{ active: localSettings.combat.combatSpeed === speed }"
                @click="localSettings.combat.combatSpeed = speed as 1 | 2 | 3"
              >
                {{ speed }}x
              </button>
            </div>
          </div>

          <div class="setting-item">
            <div class="setting-label">
              <span>自动使用血瓶阈值</span>
              <span class="setting-value">{{ Math.round(localSettings.combat.hpPotionThreshold * 100) }}%</span>
            </div>
            <input
              type="range"
              v-model.number="localSettings.combat.hpPotionThreshold"
              min="0.1"
              max="0.9"
              step="0.05"
              class="slider"
            />
          </div>

          <div class="setting-item">
            <div class="setting-label">
              <span>自动使用增益Buff</span>
            </div>
            <label class="toggle">
              <input type="checkbox" v-model="localSettings.combat.autoUseBuffs" />
              <span class="toggle-slider"></span>
            </label>
          </div>
        </div>

        <!-- 通知设置 -->
        <div v-if="activeTab === 'notifications'" class="settings-content">
          <div class="setting-item">
            <div class="setting-label">
              <span>🏆 成就通知</span>
            </div>
            <label class="toggle">
              <input type="checkbox" v-model="localSettings.notifications.achievementNotify" />
              <span class="toggle-slider"></span>
            </label>
          </div>

          <div class="setting-item">
            <div class="setting-label">
              <span>🌤 天气变化通知</span>
            </div>
            <label class="toggle">
              <input type="checkbox" v-model="localSettings.notifications.weatherNotify" />
              <span class="toggle-slider"></span>
            </label>
          </div>

          <div class="setting-item">
            <div class="setting-label">
              <span>🏴 入侵通知</span>
            </div>
            <label class="toggle">
              <input type="checkbox" v-model="localSettings.notifications.invasionNotify" />
              <span class="toggle-slider"></span>
            </label>
          </div>

          <div class="setting-item">
            <div class="setting-label">
              <span>📋 每日任务通知</span>
            </div>
            <label class="toggle">
              <input type="checkbox" v-model="localSettings.notifications.dailyQuestNotify" />
              <span class="toggle-slider"></span>
            </label>
          </div>
        </div>

        <!-- 显示设置 -->
        <div v-if="activeTab === 'display'" class="settings-content">
          <div class="setting-item">
            <div class="setting-label">
              <span>显示伤害数字</span>
            </div>
            <label class="toggle">
              <input type="checkbox" v-model="localSettings.display.showDamageNumbers" />
              <span class="toggle-slider"></span>
            </label>
          </div>

          <div class="setting-item">
            <div class="setting-label">
              <span>紧凑数值格式 (K/M/B)</span>
            </div>
            <label class="toggle">
              <input type="checkbox" v-model="localSettings.display.compactNumbers" />
              <span class="toggle-slider"></span>
            </label>
          </div>

          <div class="setting-item">
            <div class="setting-label">
              <span>显示动画效果</span>
            </div>
            <label class="toggle">
              <input type="checkbox" v-model="localSettings.display.showAnimations" />
              <span class="toggle-slider"></span>
            </label>
          </div>

          <div class="setting-item">
            <div class="setting-label">
              <span>色盲模式</span>
            </div>
            <select v-model="localSettings.display.colorBlindMode" class="select">
              <option value="none">关闭</option>
              <option value="protanopia">红色盲</option>
              <option value="deuteranopia">绿色盲</option>
              <option value="tritanopia">蓝色盲</option>
            </select>
          </div>

          <div class="setting-item">
            <div class="setting-label">
              <span>字体大小</span>
            </div>
            <div class="size-buttons">
              <button
                v-for="size in (['small', 'medium', 'large'] as const)"
                :key="size"
                class="size-btn"
                :class="{ active: localSettings.display.fontSize === size }"
                @click="localSettings.display.fontSize = size"
              >
                {{ size === 'small' ? '小' : size === 'medium' ? '中' : '大' }}
              </button>
            </div>
          </div>
        </div>

        <!-- 存档设置 -->
        <div v-if="activeTab === 'save'" class="settings-content">
          <div class="setting-item">
            <div class="setting-label">
              <span>自动存档</span>
            </div>
            <label class="toggle">
              <input type="checkbox" v-model="localSettings.save.autoSaveEnabled" />
              <span class="toggle-slider"></span>
            </label>
          </div>

          <div class="setting-item">
            <div class="setting-label">
              <span>自动存档间隔</span>
              <span class="setting-value">{{ localSettings.save.autoSaveInterval }} 分钟</span>
            </div>
            <input
              type="range"
              v-model.number="localSettings.save.autoSaveInterval"
              :disabled="!localSettings.save.autoSaveEnabled"
              min="1"
              max="30"
              step="1"
              class="slider"
            />
          </div>
        </div>

        <!-- 底部按钮 -->
        <div class="settings-footer">
          <button class="btn btn-secondary" @click="resetToDefault">重置默认</button>
          <div class="footer-right">
            <button class="btn btn-secondary" @click="emit('close')">取消</button>
            <button class="btn btn-primary" @click="saveSettings">保存</button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.settings-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.8);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.settings-panel {
  background: var(--bg-body);
  border: 2px solid var(--border-subtle);
  border-radius: 12px;
  width: 90%;
  max-width: 500px;
  max-height: 80vh;
  display: flex;
  flex-direction: column;
}

.settings-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 1.5rem;
  border-bottom: 1px solid var(--border-subtle);
}

.settings-header h2 {
  margin: 0;
  color: var(--color-gold);
}

.btn-close {
  background: none;
  border: none;
  color: var(--text-dimmer);
  font-size: 1.5rem;
  cursor: pointer;
}

.btn-close:hover {
  color: #fff;
}

.settings-tabs {
  display: flex;
  border-bottom: 1px solid var(--border-subtle);
  overflow-x: auto;
}

.tab-btn {
  flex: 1;
  padding: 0.75rem;
  background: none;
  border: none;
  color: var(--text-dimmer);
  cursor: pointer;
  font-size: 0.85rem;
  white-space: nowrap;
  transition: all 0.2s;
}

.tab-btn:hover {
  color: #fff;
  background: rgba(255, 255, 255, 0.05);
}

.tab-btn.active {
  color: var(--color-gold);
  border-bottom: 2px solid var(--color-gold);
}

.settings-content {
  padding: 1rem 1.5rem;
  overflow-y: auto;
  flex: 1;
}

.setting-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 0;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
}

.setting-label {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.setting-label span:first-child {
  color: #fff;
}

.setting-value {
  color: var(--text-dimmer);
  font-size: 0.85rem;
}

.slider {
  width: 120px;
  accent-color: var(--color-gold);
}

.toggle {
  position: relative;
  display: inline-block;
  width: 48px;
  height: 24px;
}

.toggle input {
  opacity: 0;
  width: 0;
  height: 0;
}

.toggle-slider {
  position: absolute;
  cursor: pointer;
  inset: 0;
  background: var(--border-subtle);
  border-radius: 24px;
  transition: 0.3s;
}

.toggle-slider::before {
  content: '';
  position: absolute;
  height: 18px;
  width: 18px;
  left: 3px;
  bottom: 3px;
  background: #fff;
  border-radius: 50%;
  transition: 0.3s;
}

.toggle input:checked + .toggle-slider {
  background: var(--color-gold);
}

.toggle input:checked + .toggle-slider::before {
  transform: translateX(24px);
}

.speed-buttons,
.size-buttons {
  display: flex;
  gap: 0.5rem;
}

.speed-btn,
.size-btn {
  padding: 0.4rem 0.8rem;
  background: var(--border-subtle);
  border: 1px solid var(--border-strong);
  border-radius: 4px;
  color: #fff;
  cursor: pointer;
  font-size: 0.85rem;
  transition: all 0.2s;
}

.speed-btn.active,
.size-btn.active {
  background: var(--color-gold);
  color: #000;
  border-color: var(--color-gold);
}

.select {
  padding: 0.4rem 0.8rem;
  background: var(--border-subtle);
  border: 1px solid var(--border-strong);
  border-radius: 4px;
  color: #fff;
  font-size: 0.85rem;
}

.settings-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 1.5rem;
  border-top: 1px solid var(--border-subtle);
}

.footer-right {
  display: flex;
  gap: 0.5rem;
}

.btn {
  padding: 0.5rem 1rem;
  border: none;
  border-radius: 6px;
  cursor: pointer;
  font-size: 0.9rem;
  transition: all 0.2s;
}

.btn-secondary {
  background: var(--border-subtle);
  color: #fff;
}

.btn-secondary:hover {
  background: var(--border-strong);
}

.btn-primary {
  background: var(--color-gold);
  color: #000;
  font-weight: 600;
}

.btn-primary:hover {
  background: var(--color-gold-bright);
}
</style>
