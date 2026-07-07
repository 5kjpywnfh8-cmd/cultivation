import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = process.cwd();

function readSource(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), 'utf8');
}

test('formal quest flow has no public skip action and debug-skipped quests are visibly marked', () => {
  const questSystem = readSource('src/systems/QuestSystem.ts');
  const questPanel = readSource('src/ui/QuestPanel.vue');

  assert.equal(/skipQuest\s*\(/.test(questSystem), false, 'QuestSystem must not expose a formal skipQuest API');
  assert.equal(/emit\('skip'/.test(questPanel), false, 'QuestPanel must not expose a player-facing quest skip action');
  assert.match(questPanel, /skipped:\s*'[^']*调试跳过'/, 'Skipped quest state must be explicitly labeled as debug');
  assert.match(questPanel, /status-skipped/, 'Skipped quest state must have a distinct debug status class');
});

test('achievement completion and stage-up events produce toast notifications', () => {
  const app = readSource('src/App.vue');

  assert.match(app, /events\.on\('achievement:completed'/, 'App must listen for achievement completion events');
  assert.match(app, /events\.on\('achievement:stageUp'/, 'App must listen for achievement stage-up events');
  assert.match(app, /showToast\(`[^`]*成就达成/, 'Completed achievements must show a toast notification');
  assert.match(app, /showToast\(`[^`]*达成\$\{stageNames/, 'Achievement stage-ups must show a toast notification');
});
