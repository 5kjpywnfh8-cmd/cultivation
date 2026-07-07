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

function readConfig(name) {
  return JSON.parse(fs.readFileSync(path.join(root, 'src/config', `${name}.json`), 'utf8'));
}

test('maps generate hidden areas, ancient ruins, and monster chest drops', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { MapSystem } = loadTsModule('src/systems/MapSystem.ts');

  const state = createNewPlayerState();
  state.combat.currentPlanet = 'origin';
  const events = new EventBus();
  const mapSystem = new MapSystem(state, events, readConfig('planet-maps').planetMaps);

  mapSystem.getMap('origin');
  const hiddenAreas = mapSystem.getHiddenAreas('origin');
  assert.ok(hiddenAreas.length >= 1 && hiddenAreas.length <= 3, 'each generated planet should have 1-3 hidden areas');
  assert.ok(hiddenAreas.every(area => area.unlockType && Object.keys(area.rewards).length > 0), 'hidden areas need clues and rewards');

  for (const planetId of ['hundun', 'youming', 'shenyuan']) {
    mapSystem.getMap(planetId);
  }
  const ruinIds = new Set(mapSystem.getAncientRuins().map(ruin => ruin.id));
  assert.ok(ruinIds.has('ruin_hundun'), 'hundun should contain its ancient ruin');
  assert.ok(ruinIds.has('ruin_youming'), 'youming should contain its ancient ruin');
  assert.ok(ruinIds.has('ruin_shenyuan'), 'shenyuan should contain its ancient ruin');

  const realRandom = Math.random;
  Math.random = () => 0.01;
  try {
    events.emit('combat:victory', { isBoss: false, targetId: 'design_test_monster' });
  } finally {
    Math.random = realRandom;
  }

  const chest = mapSystem.getChests('origin').find(item => !item.opened);
  assert.ok(chest, 'non-boss monster victory should be able to create a treasure chest at the 5% design chance');

  const opened = mapSystem.openChest('origin', chest.x, chest.y);
  assert.equal(opened.success, true, 'spawned chest should be openable through MapSystem');
  assert.equal(state.stats_log.chestsOpened, 1, 'opening chest should update exploration achievement stats');
});

test('random planet exploration points, progress, and offline auto-discovery form a closed loop', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { MapSystem } = loadTsModule('src/systems/MapSystem.ts');
  const { RandomPlanetSystem } = loadTsModule('src/systems/RandomPlanetSystem.ts');

  const state = createNewPlayerState();
  const events = new EventBus();
  const mapSystem = new MapSystem(state, events, readConfig('planet-maps').planetMaps);
  const randomPlanets = new RandomPlanetSystem(state, events, mapSystem);

  assert.equal(randomPlanets.getExplorePoints().max, 50, 'base explore point cap should be 50');

  for (let i = 0; i < 10; i++) {
    events.emit('shop:purchased', { itemId: `point_pack_${i}` });
  }
  assert.equal(randomPlanets.getExplorePoints().current, 50, 'explore points should clamp at cap');

  const active = randomPlanets.explore();
  assert.equal(active.success, true, 'active exploration should spend a point and discover a planet');
  assert.equal(randomPlanets.getExplorePoints().current, 49);

  for (let i = 0; i < 100; i++) {
    events.emit('resource:gathered', { resourceId: 'iron_ore' });
  }
  const milestone100 = randomPlanets.getExploreProgress().milestones.find(item => item.progress === 100);
  assert.equal(milestone100?.claimed, true, '100 exploration progress milestone should be awarded');
  assert.ok(randomPlanets.calculateOfflineDiscoveryCount(4 * 3600) >= 1, '4 offline hours should guarantee at least one discovery');
});
