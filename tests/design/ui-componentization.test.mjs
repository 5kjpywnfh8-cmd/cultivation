import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = process.cwd();

function readSource(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), 'utf8');
}

test('business panels remain split out of App.vue', () => {
  const appSource = readSource('src/App.vue');
  const requiredPanels = [
    'MapPanel',
    'ProductionPanel',
    'QuestPanel',
    'AchievementPanel',
    'EventPanel',
    'TradePanel',
    'CodexPanel',
  ];

  for (const panelName of requiredPanels) {
    assert.ok(fs.existsSync(path.join(root, 'src/ui', `${panelName}.vue`)), `${panelName}.vue must exist`);
    assert.match(appSource, new RegExp(`import ${panelName} from './ui/${panelName}\\.vue'`), `App.vue must import ${panelName}`);
  }

  assert.doesNotMatch(appSource, /class="quest-item"/, 'Quest list rendering must stay in QuestPanel');
  assert.doesNotMatch(appSource, /class="event-card"/, 'Event list rendering must stay in EventPanel');
  assert.doesNotMatch(appSource, /class="trade-card"/, 'Trade list rendering must stay in TradePanel');
});

test('ui panels do not directly mutate deep game state outside explicit UI settings', () => {
  const uiDir = path.join(root, 'src/ui');
  const allowed = [
    {
      file: 'CombatPanel.vue',
      pattern: /props\.state\.settings\.combatSpeed\s*=/,
      reason: 'combat speed is a UI setting',
    },
  ];

  for (const file of fs.readdirSync(uiDir).filter(name => name.endsWith('.vue'))) {
    const source = readSource(path.join('src/ui', file));
    const directMutations = source.match(/props\.state\.(?!settings\.)[A-Za-z0-9_.$[\]]+\s*=/g) ?? [];
    const disallowed = directMutations.filter(mutation =>
      !allowed.some(entry => entry.file === file && entry.pattern.test(mutation)),
    );

    assert.deepEqual(
      disallowed,
      [],
      `${file} should emit commands instead of directly mutating deep game state`,
    );
  }
});
