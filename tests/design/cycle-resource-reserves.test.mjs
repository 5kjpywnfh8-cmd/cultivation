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

test('new cycle scales only basic resource reserves with designed multipliers', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { CycleSystem } = loadTsModule('src/systems/CycleSystem.ts');

  const state = createNewPlayerState();
  const tribulation = state.combat.dungeons.find(dungeon => dungeon.id === 'tribulation');
  tribulation.highestFloor = 9;

  state.planets.origin.resourceReserves.iron_ore = { current: 100, max: 1000, regenRate: 10 };
  state.planets.hundun.resourceReserves.dao_fragment = { current: 1, max: 500, regenRate: 0 };

  const cycleSystem = new CycleSystem(state, new EventBus());
  const started = cycleSystem.startNewCycle();

  assert.equal(started, true);
  assert.equal(state.cycle.currentCycle, 2);
  assert.equal(state.cycle.resourceMultiplier, 1.2);
  assert.deepEqual(state.planets.origin.resourceReserves.iron_ore, {
    current: 1200,
    max: 1200,
    regenRate: 12,
  });
  assert.deepEqual(state.planets.hundun.resourceReserves.dao_fragment, {
    current: 500,
    max: 500,
    regenRate: 0,
  });
});
