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

function createBuilding(type, x, y, storedResources = {}) {
  const now = Date.now();
  const maxHp = type === 'miner' ? 300 : 500;
  return {
    id: `origin:${x}:${y}`,
    type,
    x,
    y,
    level: 1,
    planetId: 'origin',
    hp: maxHp,
    maxHp,
    storedResources,
    lastProducedAt: now,
    paused: false,
    autoCollect: false,
  };
}

test('manual mine collection consumes a fixed amount from the vein reserve without refilling it on cooldown', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { MapSystem } = loadTsModule('src/systems/MapSystem.ts');

  const state = createNewPlayerState();
  state._maps = {
    origin: [[{
      x: 0,
      y: 0,
      type: 'mine',
      status: 'revealed',
      resourceId: 'iron_ore',
      resourceAmount: 129600,
      maxResourceAmount: 129600,
    }]],
  };
  state._playerPositions = { origin: { x: 0, y: 0 } };

  const mapSystem = new MapSystem(state, new EventBus(), readConfig('planet-maps').planetMaps);
  mapSystem.afterLoad();

  const result = mapSystem.collectResource('origin', 0, 0);
  assert.equal(result.success, true, 'current tile should be directly collectable');
  assert.equal(result.rewards?.iron_ore, 180, 'manual iron collection should use the fixed 180-per-click amount');
  assert.equal(state.inventory.items.iron_ore?.name, '铁矿', 'collected resource should enter inventory with a Chinese name');

  const tile = mapSystem.getMap('origin')[0][0];
  assert.equal(tile.resourceAmount, 129420, 'manual collection should reduce but not empty the current reserve');
  assert.ok(tile.cooldownEndsAt, 'manual collection should start an action cooldown');
  assert.ok(tile.cooldownEndsAt - Date.now() <= 31_000, 'mine cooldown should be around 30 seconds for MVP manual playtesting');

  tile.cooldownEndsAt = Date.now() - 1;
  mapSystem.update(0);
  assert.equal(tile.resourceAmount, 129420, 'mine cooldown ending should not refill the vein reserve');
  assert.equal(tile.cooldownEndsAt, undefined, 'mine cooldown ending should only clear the action lock');
});

test('miners produce and store only the mineral type of their vein', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { MapSystem } = loadTsModule('src/systems/MapSystem.ts');

  const state = createNewPlayerState();
  const now = Date.now();
  state._maps = {
    origin: [[{
      x: 0,
      y: 0,
      type: 'mine',
      status: 'revealed',
      resourceId: 'copper_ore',
      resourceAmount: 64800,
      maxResourceAmount: 64800,
      buildingId: 'miner',
      originalType: 'mine',
      originalResourceId: 'copper_ore',
      originalResourceAmount: 64800,
    }]],
  };
  state._lastAutoProductionAt = now - 60_000;
  state._buildings = {
    'origin:0:0': {
      ...createBuilding('miner', 0, 0),
      lastProducedAt: now - 60_000,
    },
  };

  const mapSystem = new MapSystem(state, new EventBus(), readConfig('planet-maps').planetMaps);
  mapSystem.afterLoad();

  const miner = mapSystem.getBuilding('origin', 0, 0);
  assert.ok(miner, 'fixture miner should exist');
  assert.equal(typeof mapSystem.getBuildingProductionPerMin, 'function', 'dynamic production must be available to the UI');

  const production = mapSystem.getBuildingProductionPerMin(miner);
  assert.deepEqual(production, { copper_ore: 90 }, 'miner output should be bound to the copper vein');
  const capacities = mapSystem.getBuildingStorageCapacities(miner);
  assert.deepEqual(capacities, { copper_ore: 2700 }, 'miner storage should only expose the vein mineral capacity');

  mapSystem.update(0);
  assert.equal(miner.storedResources.copper_ore, 90, 'miner should store copper after one minute');
  assert.equal(miner.storedResources.iron_ore, undefined, 'miner should not produce generic iron on a copper vein');
  assert.equal(mapSystem.getMap('origin')[0][0].resourceAmount, 64710, 'automatic mining should consume the vein reserve');
});

test('generated mineral veins use reserve-scale totals instead of per-click quantities', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { MapSystem } = loadTsModule('src/systems/MapSystem.ts');

  const state = createNewPlayerState();
  const mapSystem = new MapSystem(state, new EventBus(), readConfig('planet-maps').planetMaps);
  mapSystem.afterLoad();

  const mines = mapSystem.getMap('origin').flat().filter(tile => tile.type === 'mine');
  assert.ok(mines.length > 0, 'origin map should generate mine tiles');
  const minerPerMinute = { iron_ore: 180, copper_ore: 90, star_dust: 90 };
  for (const tile of mines) {
    const resourceId = tile.resourceId;
    const requiredReserve = (minerPerMinute[resourceId] ?? 1) * 60 * 12;
    assert.ok(
      (tile.maxResourceAmount ?? 0) >= requiredReserve,
      `${resourceId} reserve should support at least 12 hours of miner output at 1x reserve`,
    );
  }
});

test('saved low-scale mine reserves migrate to the 12-hour baseline without requiring a new save', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { MapSystem } = loadTsModule('src/systems/MapSystem.ts');

  const state = createNewPlayerState();
  state._maps = {
    origin: [[{
      x: 0,
      y: 0,
      type: 'mine',
      status: 'revealed',
      resourceId: 'copper_ore',
      resourceAmount: 240,
      maxResourceAmount: 240,
    }]],
  };
  state._playerPositions = { origin: { x: 0, y: 0 } };

  const mapSystem = new MapSystem(state, new EventBus(), readConfig('planet-maps').planetMaps);
  mapSystem.afterLoad();

  const tile = mapSystem.getMap('origin')[0][0];
  assert.equal(tile.maxResourceAmount, 64800, 'old copper veins should be raised to a 12-hour miner reserve');
  assert.equal(tile.resourceAmount, 64800, 'unmined old copper veins should keep their full remaining ratio after migration');
});

test('offline miner production uses the same high-throughput mineral rate and consumes reserves', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { SaveSystem } = loadTsModule('src/systems/SaveSystem.ts');

  const state = createNewPlayerState();
  const now = Date.now();
  state.lastOnlineAt = now - 60_000;
  state.offlineConfig.autoProduce = true;
  state._maps = {
    origin: [[{
      x: 0,
      y: 0,
      type: 'mine',
      status: 'revealed',
      resourceId: 'copper_ore',
      resourceAmount: 64800,
      maxResourceAmount: 64800,
      buildingId: 'miner',
      originalType: 'mine',
      originalResourceId: 'copper_ore',
      originalResourceAmount: 64800,
    }]],
  };
  state._buildings = {
    'origin:0:0': {
      ...createBuilding('miner', 0, 0),
      lastProducedAt: now - 60_000,
    },
  };

  const saveSystem = new SaveSystem(state, new EventBus());
  const rewards = saveSystem.calculateOfflineRewards();

  assert.ok(rewards, 'one offline minute should produce a reward preview');
  assert.equal(rewards.resources.copper_ore, 45, 'offline building production should apply the 50% offline coefficient to 90/min copper mining');
  assert.equal(state._maps.origin[0][0].resourceAmount, 64755, 'offline mining should consume the saved vein reserve');
});

test('map tile panel renders resource names, reserve caps, cooldowns, current-tile actions and storage capacities', () => {
  const source = fs.readFileSync(path.join(root, 'src/ui/MapPanel.vue'), 'utf8');
  const appSource = fs.readFileSync(path.join(root, 'src/App.vue'), 'utf8');

  assert.match(source, /import\s+\{\s*getItemName\s*\}/, 'MapPanel should use the shared Chinese item name helper');
  assert.match(source, /资源:\s*\{\{\s*getItemName\(selectedTileInfo\.tile\.resourceId\)/, 'resource row should show the mineral/herb name');
  assert.match(source, /储量:\s*\{\{\s*selectedTileInfo\.tile\.resourceAmount/, 'reserve row should show current reserve');
  assert.match(source, /maxResourceAmount/, 'reserve row should include max reserve');
  assert.match(source, /formatCooldown/, 'cooldown row should show remaining time or no cooldown');
  assert.match(source, /canOperate/, 'actions should use a current-or-adjacent operation flag');
  assert.match(source, /isPlayerHere/, 'current tile must count as operable');
  assert.doesNotMatch(source, /<span class="production-res">\{\{\s*resId\s*\}\}<\/span>/, 'production preview must not show raw resource ids');
  assert.doesNotMatch(source, /\{\{\s*resId\s*\}\}\s*×\{\{\s*amount\s*\}\}/, 'storage preview must not show raw resource ids');
  assert.match(source, /storageCapacities/, 'building detail should receive and render per-resource storage capacity');
  assert.match(source, /容量/, 'building storage row should show capacity');
  assert.match(source, /mineralReserveRows/, 'map panel should summarize current planet mineral reserves');
  assert.match(source, /矿物总储量/, 'reserve summary should be labeled as planet mineral reserve totals');
  assert.match(source, /buildingIcon/, 'canvas should draw a visible building marker on occupied tiles');
  assert.match(appSource, /getBuildingProductionPerMin\(b\)/, 'App should pass dynamic building production to the map panel');
});

test('map panel treats farms as planting land instead of reserve nodes', () => {
  const source = fs.readFileSync(path.join(root, 'src/ui/MapPanel.vue'), 'utf8');
  const appSource = fs.readFileSync(path.join(root, 'src/App.vue'), 'utf8');

  const canvasIndex = source.indexOf('class="canvas-shell"');
  const scanIndex = source.indexOf('class="map-resource-scan"');
  assert.ok(canvasIndex >= 0, 'map canvas should still render');
  assert.ok(scanIndex > canvasIndex, 'resource scan should sit below the map matrix');

  assert.match(source, /farmSummaryRows/, 'map scan should include farm operating summaries');
  assert.match(source, /wildHarvestsRemaining/, 'farm details should show remaining wild harvest charges');
  assert.match(source, /cropId/, 'farm facility details should show the planted crop');
  assert.match(source, /nutrition/, 'farm facility details should show nutrition');
  assert.match(source, /seedId/, 'crop selector should show seed requirements');
  assert.match(source, /applyFertilizer|fertilizer/, 'farm facility details should expose fertilizer operation');
  assert.match(source, /wild-resource-warning/, 'overwriting wild farm resources should have an explicit confirmation warning');
  assert.doesNotMatch(source, /tile\.type === 'farm'[\s\S]{0,240}maxResourceAmount/, 'farm details should not display mine-style max reserves');
  assert.match(appSource, /@setFarmCrop="handleMapSetFarmCrop"/, 'App should route crop selection through MapSystem');
  assert.match(appSource, /@applyFertilizer="handleMapApplyFertilizer"/, 'App should route fertilizer usage through MapSystem');
});
