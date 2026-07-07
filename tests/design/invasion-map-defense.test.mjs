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

function createBuilding(type, x, y, hp, maxHp = hp) {
  return {
    id: `lingzhi:${x}:${y}`,
    type,
    x,
    y,
    level: 1,
    planetId: 'lingzhi',
    hp,
    maxHp,
    storedResources: {},
    lastProducedAt: Date.now(),
    paused: false,
    autoCollect: false,
  };
}

test('invasion system uses map defense APIs and not legacy DefenseSystem as main input', () => {
  const source = fs.readFileSync(path.join(root, 'src/systems/InvasionSystem.ts'), 'utf8');
  assert.doesNotMatch(source, /DefenseSystem/, 'new invasion flow must not import or use legacy DefenseSystem');
  assert.match(source, /setMapSystem\(/, 'invasion system must accept MapSystem');
  assert.match(source, /getMapDefenseSummary\(/, 'eligible invasions must read map building state');
  assert.match(source, /resolveInvasionTick\(/, 'active invasions must resolve through map buildings and towers');
});

test('invasion nests are destroyable cooldown state and survive save reload', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { InvasionSystem } = loadTsModule('src/systems/InvasionSystem.ts');

  const state = createNewPlayerState();
  state.planets.lingzhi.unlocked = true;

  const invasionSystem = new InvasionSystem(state, new EventBus());
  const initialNests = invasionSystem.getNestStatus('lingzhi');

  assert.equal(initialNests.length, 3, 'unlocked invasion planet should expose three map nests');
  assert.equal(initialNests[0].destroyed, false, 'fresh nest starts active');
  assert.equal(invasionSystem.destroyNest('lingzhi', 0), true, 'nest should be destroyable');

  const destroyedNests = invasionSystem.getNestStatus('lingzhi');
  assert.equal(destroyedNests[0].destroyed, true, 'destroyed nest state should be visible immediately');
  assert.ok(destroyedNests[0].respawnIn > 0, 'destroyed nest should enter cooldown');

  invasionSystem.beforeSave();
  assert.ok(state._invasionNests?.lingzhi_0?.destroyed, 'destroyed nest state must be written to save state');

  const reloadedSystem = new InvasionSystem(state, new EventBus());
  reloadedSystem.afterLoad();
  const reloadedNests = reloadedSystem.getNestStatus('lingzhi');

  assert.equal(reloadedNests[0].destroyed, true, 'destroyed nest state must survive reload');
  assert.ok(reloadedNests[0].respawnIn > 0, 'nest cooldown must survive reload');
});

test('map invasion tick lets defense towers damage monsters and writes building hp loss', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { MapSystem } = loadTsModule('src/systems/MapSystem.ts');

  const state = createNewPlayerState();
  state.planets.lingzhi.unlocked = true;
  state.stats.attack = 20;
  state._buildings = {
    'lingzhi:0:0': createBuilding('defense_tower', 0, 0, 500),
    'lingzhi:1:0': createBuilding('smelter', 1, 0, 500),
  };

  const mapSystem = new MapSystem(
    state,
    new EventBus(),
    JSON.parse(fs.readFileSync(path.join(root, 'src/config/planet-maps.json'), 'utf8')).planetMaps,
  );
  mapSystem.afterLoad();

  const monsters = [{ id: 'invader', hp: 1000, maxHp: 1000, attack: 40 }];
  const beforeTowerHp = mapSystem.getBuilding('lingzhi', 0, 0).hp;
  const result = mapSystem.resolveInvasionTick('lingzhi', monsters, 1, 'normal', { x: 3, y: 0 });
  const afterTower = mapSystem.getBuilding('lingzhi', 0, 0);

  assert.ok(result.defenseTowerCount >= 1, 'map tick should count defense tower buildings');
  assert.ok(monsters[0].hp < monsters[0].maxHp, 'defense tower should damage invading monster');
  assert.ok(afterTower.hp < beforeTowerHp, 'invading monster should damage a concrete building hp value');
});
