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

test('galaxy exploration gate quests are completable before entering the gated planet', () => {
  const officialPlanetIds = new Set(Object.keys(readConfig('planet-config').planets));
  const quests = readConfig('quest-config').quests;

  for (const questId of ['exp_1', 'exp_2', 'exp_3', 'exp_4', 'exp_5', 'exp_6', 'exp_7']) {
    const quest = quests[questId];
    assert.ok(quest, `${questId} must exist`);

    for (const objective of quest.objectives) {
      assert.notEqual(
        objective.type === 'explore' && officialPlanetIds.has(objective.target),
        true,
        `${questId} must use scan, clue, combat, or resource objectives instead of entering ${objective.target}`,
      );
    }
  }
});

test('new saves require the galaxy side quest before entering a new galaxy', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { PlanetSystem } = loadTsModule('src/systems/PlanetSystem.ts');

  const state = createNewPlayerState();
  state.realm.level = 21;
  const planets = new PlanetSystem(state, new EventBus());

  assert.deepEqual(
    planets.canAccessGalaxy('spirit'),
    { can: false, reason: '需要完成星系探索支线 exp_4 后才能进入 灵修星系' },
    'new saves should not enter the spirit galaxy before the side quest is complete',
  );

  state.quests.quests.exp_4 = {
    questId: 'exp_4',
    status: 'claimed',
    currentProgress: 1,
    targetProgress: 1,
    completedAt: Date.now(),
  };

  assert.equal(planets.canAccessGalaxy('spirit').can, true);
  assert.equal(planets.unlockPlanet('youming'), true, 'claimed side quest should unlock the first spirit-galaxy planet');
});

test('old saves keep already unlocked planets accessible after galaxy migration', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { PlanetSystem } = loadTsModule('src/systems/PlanetSystem.ts');

  const state = createNewPlayerState();
  state.realm.level = 21;
  state.planets.youming.unlocked = true;
  state.galaxies = { mortal: true, spirit: false, tribulation: false, immortal: false };

  const planets = new PlanetSystem(state, new EventBus());
  planets.afterLoad();

  assert.equal(planets.isPlanetGalaxyUnlocked('youming'), true);
  assert.equal(planets.switchPlanet('youming'), true, 'migration must not relock already unlocked planets');
});
