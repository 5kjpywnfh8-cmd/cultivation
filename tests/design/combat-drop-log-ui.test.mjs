import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();

function readSource(file) {
  return fs.readFileSync(path.join(root, file), 'utf8');
}

test('combat page removes floating damage and combo popups', () => {
  const app = readSource('src/App.vue');
  const settings = readSource('src/ui/SettingsPanel.vue');

  assert.doesNotMatch(app, /import DamageNumbers/, 'App.vue should not import floating damage popup component');
  assert.doesNotMatch(app, /<DamageNumbers\b/, 'combat page should not mount floating damage or combo numbers');
  assert.doesNotMatch(settings, /显示伤害数字/, 'settings should not expose a dead damage-number toggle after popups are removed');
});

test('combat page exposes a readable drop log instead of relying on popup rewards', () => {
  const combatPanel = readSource('src/ui/CombatPanel.vue');
  const combatSystem = readSource('src/systems/CombatSystem.ts');

  assert.match(combatPanel, /class="drop-log-section"/, 'CombatPanel should render a dedicated drop log section');
  assert.match(combatPanel, /const recentDrops = computed/, 'drop log should read recent drops from combat state');
  assert.match(combatPanel, /state\.combat\.lastDropItems/, 'drop log should use the system-owned lastDropItems state');
  assert.match(combatPanel, /掉落日志/, 'drop log should have a clear visible label');
  assert.match(combatPanel, /暂无掉落/, 'drop log should provide an empty state');
  assert.match(combatSystem, /this\.addLog\([^)]*'drop'/s, 'CombatSystem should write drop entries into the structured combat log');
});
