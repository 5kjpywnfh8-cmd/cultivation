import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';
import ts from 'typescript';

const root = process.cwd();
const nodeRequire = createRequire(import.meta.url);
const moduleCache = new Map();

function loadTsModule(filePath) {
  const absolutePath = path.resolve(root, filePath);
  if (moduleCache.has(absolutePath)) return moduleCache.get(absolutePath).exports;

  const source = fs.readFileSync(absolutePath, 'utf8');
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;

  const mod = { exports: {} };
  moduleCache.set(absolutePath, mod);

  const dirname = path.dirname(absolutePath);
  const localRequire = specifier => {
    if (!specifier.startsWith('.')) return nodeRequire(specifier);

    const basePath = path.resolve(dirname, specifier);
    const candidates = [
      basePath,
      `${basePath}.ts`,
      `${basePath}.json`,
      path.join(basePath, 'index.ts'),
    ];

    for (const candidate of candidates) {
      if (!fs.existsSync(candidate)) continue;
      if (candidate.endsWith('.json')) {
        return JSON.parse(fs.readFileSync(candidate, 'utf8'));
      }
      if (candidate.endsWith('.ts')) {
        return loadTsModule(candidate);
      }
      return nodeRequire(candidate);
    }

    return nodeRequire(specifier);
  };

  new Function('require', 'module', 'exports', '__filename', '__dirname', output)(
    localRequire,
    mod,
    mod.exports,
    absolutePath,
    dirname,
  );

  return mod.exports;
}

test('tutorial exposes first-entry system bubbles and replay resets them', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { TutorialSystem } = loadTsModule('src/systems/TutorialSystem.ts');

  const state = createNewPlayerState();
  const tutorial = new TutorialSystem(state, new EventBus());

  const bubbles = tutorial.getSystemGuideBubbles();
  assert.ok(bubbles.some(bubble => bubble.routeId === 'production' && bubble.message.includes('建造建筑生产材料')));
  assert.ok(bubbles.some(bubble => bubble.routeId === 'planet' && bubble.message.includes('点击格子移动')));
  assert.ok(bubbles.some(bubble => bubble.routeId === 'enhance' && bubble.message.includes('消耗强化石')));

  const first = tutorial.triggerSystemGuide('production');
  assert.equal(first?.routeId, 'production');
  assert.equal(tutorial.triggerSystemGuide('production'), null, 'first-entry bubble should not repeat before replay');

  tutorial.reset();
  assert.equal(tutorial.triggerSystemGuide('production')?.routeId, 'production', 'replay should make system bubbles available again');
});

test('tutorial skip is a formal player action that closes the guide without granting completion rewards', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { TutorialSystem } = loadTsModule('src/systems/TutorialSystem.ts');

  const state = createNewPlayerState();
  const tutorial = new TutorialSystem(state, new EventBus());

  assert.equal(tutorial.skip(), true, 'player-facing tutorial skip should be accepted');
  assert.equal(tutorial.isCompleted(), true, 'skipped tutorial should close the guide surface');
  assert.equal(tutorial.getCurrentStep(), null, 'skipped tutorial should not expose an active step');
  assert.equal(state.tutorialCompleted, true, 'skipped tutorial should be persisted as closed');
  assert.equal(state.tutorialCompletedBy, 'skip', 'formal skip must not be recorded as debug skip');
  assert.equal(state.currency.starCoins, 0, 'skipping should not grant the formal completion reward');
  assert.equal(state.currency.spiritStones, 0, 'skipping should not grant the formal completion reward');
  assert.equal(state.currency.daoYun, 0, 'skipping should not grant the formal completion reward');
});

test('application wires tutorial replay and navigation for positioned guide bubbles', () => {
  const app = fs.readFileSync(path.join(root, 'src/App.vue'), 'utf8');
  const tutorialPanel = fs.readFileSync(path.join(root, 'src/ui/TutorialPanel.vue'), 'utf8');

  assert.match(app, /handleTutorialReplay/, 'top-level app should expose tutorial replay');
  assert.match(app, /@navigate="handleTutorialNavigate"/, 'tutorial panel navigation event should be handled by App');
  assert.doesNotMatch(app, /正式流程不支持跳过新手引导/, 'tutorial skip button must not be blocked in production');
  assert.doesNotMatch(app, /tutorialSystem\.skip\(\{\s*debug:\s*true/, 'tutorial skip button must use the formal skip path');
  assert.doesNotMatch(app, /\.tutorial-bubble\s+\.btn-skip\s*{[^}]*display:\s*none/s, 'tutorial skip button must remain visible');
  assert.match(app, /system-guide-bubble/, 'first-entry system guide bubble should have a visible UI surface');
  assert.match(tutorialPanel, /tutorial-bubble/, 'tutorial uses a guide bubble surface');
  assert.match(tutorialPanel, /tutorial-highlight/, 'tutorial highlights the target UI');
});
