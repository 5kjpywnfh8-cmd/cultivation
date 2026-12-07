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
      resolveJsonModule: true,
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

function addItem(state, id, quantity) {
  state.inventory.items[id] = { id, name: id, type: 'resource', quantity, maxStack: 0 };
}

function createEmptyMap(width, height) {
  return Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => ({
      x,
      y,
      type: 'empty',
      status: 'revealed',
    })),
  );
}

function createBuilding(type, x, y, hp, maxHp) {
  return {
    id: `origin:${x}:${y}`,
    type,
    x,
    y,
    level: 1,
    planetId: 'origin',
    hp,
    maxHp,
    storedResources: {},
    productionProgress: {},
    lastProducedAt: Date.now(),
    paused: false,
    autoCollect: false,
  };
}

test('repair station automatically repairs damaged buildings in range and consumes materials', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { MapSystem } = loadTsModule('src/systems/MapSystem.ts');

  const originalNow = Date.now;
  let fakeNow = 1_800_000_000_000;
  Date.now = () => fakeNow;

  try {
    const state = createNewPlayerState();
    state._maps = { origin: createEmptyMap(4, 1) };
    state._lastAutoProductionAt = fakeNow;
    state._lastAutoRepairAt = fakeNow - 60_000;
    state._buildings = {
      'origin:0:0': createBuilding('repair_station', 0, 0, 400, 400),
      'origin:2:0': createBuilding('smelter', 2, 0, 250, 500),
    };
    state._maps.origin[0][0].buildingId = 'repair_station';
    state._maps.origin[0][2].buildingId = 'smelter';
    addItem(state, 'iron_ore', 10);
    addItem(state, 'copper_ore', 10);

    const mapSystem = new MapSystem(state, new EventBus(), readConfig('planet-maps').planetMaps);
    mapSystem.afterLoad();
    mapSystem.update(0);

    const smelter = mapSystem.getBuilding('origin', 2, 0);
    assert.ok(smelter);
    assert.equal(smelter.hp, 300, 'Lv1 repair station should repair 10% max HP per minute');
    assert.ok(state.inventory.items.iron_ore.quantity < 10, 'auto repair should consume iron proportional to repaired HP');
    assert.ok(state.inventory.items.copper_ore.quantity < 10, 'auto repair should consume copper proportional to repaired HP');
  } finally {
    Date.now = originalNow;
  }
});

test('repair station pauses with a visible reason when repair materials are missing', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { MapSystem } = loadTsModule('src/systems/MapSystem.ts');

  const state = createNewPlayerState();
  const now = Date.now();
  state._maps = { origin: createEmptyMap(4, 1) };
  state._lastAutoRepairAt = now - 60_000;
  state._buildings = {
    'origin:0:0': createBuilding('repair_station', 0, 0, 400, 400),
    'origin:2:0': createBuilding('smelter', 2, 0, 250, 500),
  };
  state._maps.origin[0][0].buildingId = 'repair_station';
  state._maps.origin[0][2].buildingId = 'smelter';

  const mapSystem = new MapSystem(state, new EventBus(), readConfig('planet-maps').planetMaps);
  mapSystem.afterLoad();
  mapSystem.update(0);

  const station = mapSystem.getBuilding('origin', 0, 0);
  const smelter = mapSystem.getBuilding('origin', 2, 0);
  assert.ok(station);
  assert.ok(smelter);
  assert.equal(smelter.hp, 250, 'missing materials should prevent automatic repair');
  assert.equal(station.paused, true, 'station should expose paused state');
  assert.match(station.pauseReason ?? '', /iron_ore|copper_ore/, 'pause reason should show the missing material');
});

test('destroyed buildings are not restored by repair stations', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { MapSystem } = loadTsModule('src/systems/MapSystem.ts');

  const state = createNewPlayerState();
  const now = Date.now();
  state._maps = { origin: createEmptyMap(4, 1) };
  state._lastAutoRepairAt = now - 60_000;
  state._buildings = {
    'origin:0:0': createBuilding('repair_station', 0, 0, 400, 400),
  };
  state._maps.origin[0][0].buildingId = 'repair_station';
  addItem(state, 'iron_ore', 100);
  addItem(state, 'copper_ore', 100);

  const mapSystem = new MapSystem(state, new EventBus(), readConfig('planet-maps').planetMaps);
  mapSystem.afterLoad();
  mapSystem.damageBuilding('origin', 0, 0, 0);
  mapSystem.update(0);

  assert.equal(mapSystem.getBuilding('origin', 2, 0), null, 'repair station must not create missing destroyed buildings');
});
