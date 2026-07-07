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

test('star yuan rate multiplies realm, skill, set, tech and cycle bonuses independently', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { RealmSystem } = loadTsModule('src/systems/RealmSystem.ts');

  const state = createNewPlayerState();
  state.realm.level = 20;
  state.realm.realm = '筑基';
  state.realm.tier = 10;
  state.cycle.starYuanMultiplier = 4;
  state.skills.gathering_art = {
    id: 'gathering_art',
    name: '聚灵术',
    type: 'passive',
    status: 'learned',
    trainLevel: 1,
    evolutionLevel: 0,
    fragmentCount: 0,
    fragmentRequired: 0,
    cooldownEndsAt: 0,
  };

  const realmSystem = new RealmSystem(state, new EventBus(), readConfig('realm-stats').levels);
  realmSystem.getSetBonus = effectType => effectType === 'starYuanGain' ? 0.20 : 0;
  realmSystem.getTechBonus = effectType => effectType === 'starYuanGain' ? 0.25 : 0;

  const expected = 1 * (1 + 20 * 0.5) * (1 + 0.10) * (1 + 0.20) * (1 + 0.25) * 4;

  assert.equal(realmSystem.getStarYuanRate(), expected);
});
