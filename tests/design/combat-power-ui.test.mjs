import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';
import ts from 'typescript';

const root = process.cwd();
const nodeRequire = createRequire(import.meta.url);
const moduleCache = new Map();

function readSource(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), 'utf8');
}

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

test('combat power surfaces are visible in topbar, equipment, boss and dungeon entries', () => {
  const app = readSource('src/App.vue');
  const equipmentPanel = readSource('src/ui/EquipmentPanel.vue');
  const combatPanel = readSource('src/ui/CombatPanel.vue');
  const dungeonPanel = readSource('src/ui/DungeonPanel.vue');

  assert.match(app, /totalPower/, 'topbar should compute total combat power');
  assert.match(app, /总战力/, 'topbar should label total combat power');

  assert.match(equipmentPanel, /getEquipmentPower/, 'equipment panel should display system-calculated equipment power');
  assert.match(equipmentPanel, /战力/, 'equipment panel should label per-equipment combat power');

  assert.match(combatPanel, /equipmentSystem/, 'boss UI should receive the combat power source');
  assert.match(combatPanel, /当前战力/, 'boss UI should display current power');
  assert.match(combatPanel, /推荐战力/, 'boss UI should display recommended power');

  assert.match(dungeonPanel, /equipmentSystem/, 'dungeon UI should receive the combat power source');
  assert.match(dungeonPanel, /当前战力/, 'dungeon UI should display current power');
  assert.match(dungeonPanel, /推荐战力/, 'dungeon UI should display recommended power');
});

test('dungeon list exposes recommended combat power from dungeon boss stats', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { DungeonSystem } = loadTsModule('src/systems/DungeonSystem.ts');

  const state = createNewPlayerState();
  state.realm.level = 60;
  const dungeonSystem = new DungeonSystem(state, new EventBus());
  const stardustMine = dungeonSystem.getDungeonList().find(dungeon => dungeon.id === 'stardustMine');

  assert.equal(stardustMine?.recommendedPower, 1663);
});
