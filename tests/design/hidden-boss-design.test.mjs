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

function createBossSystem(state) {
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { BossSystem } = loadTsModule('src/systems/BossSystem.ts');
  return new BossSystem(state, new EventBus(), {
    setBossStats() {},
    applyEffect() {},
    getDefenseMultiplier() { return 1; },
  }, {});
}

test('hidden bosses use official planet ids and design trigger conditions', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const state = createNewPlayerState();
  const bossSystem = createBossSystem(state);

  const hidden = bossSystem.getHiddenBosses();
  assert.deepEqual(hidden.map(boss => [boss.id, boss.name, boss.planetId]), [
    ['hidden_mineral_god', '矿脉之神', 'xuantie'],
    ['hidden_vine_queen', '万藤女皇', 'lingzhi'],
    ['hidden_undead_king', '冥王真身', 'youming'],
    ['hidden_thunder_god', '雷神本尊', 'tianjing'],
    ['hidden_chaos_lord', '混沌之主', 'hundun'],
  ]);

  state.combat.bossKillCounts.xuantie_behemoth = 10;
  assert.equal(bossSystem.canChallengeHiddenBoss('hidden_mineral_god'), true, '10 mineral behemoth kills should unlock mineral god');

  state.planets.origin.farmPlots = Array.from({ length: 12 }, (_, index) => ({ plotId: index, seedId: null, plantedAt: 0, harvestAt: 0, level: 1, autoReplant: false }));
  assert.equal(bossSystem.canChallengeHiddenBoss('hidden_vine_queen'), false, 'farms on other planets must not unlock lingzhi hidden boss');
  state.planets.lingzhi.farmPlots = Array.from({ length: 12 }, (_, index) => ({ plotId: index, seedId: null, plantedAt: 0, harvestAt: 0, level: 1, autoReplant: false }));
  assert.equal(bossSystem.canChallengeHiddenBoss('hidden_vine_queen'), true, '12 lingzhi farm plots should unlock vine queen');

  state.inventory.items.ghost_fire = { id: 'ghost_fire', name: '幽冥火', type: 'resource', quantity: 100, maxStack: 999 };
  assert.equal(bossSystem.canChallengeHiddenBoss('hidden_undead_king'), true, '100 ghost fire should unlock undead king');

  state.weather.currentWeathers.tianjing = 'thunderstorm';
  state.planets.tianjing.currentWeather = 'thunderstorm';
  state.combat.bossKillCounts.tianjing_thunderlord = 1;
  assert.equal(bossSystem.canChallengeHiddenBoss('hidden_thunder_god'), true, 'thunderlord kill during thunderstorm should unlock thunder god');

  state.inventory.items.dao_fragment = { id: 'dao_fragment', name: '道韵碎片', type: 'resource', quantity: 50, maxStack: 999 };
  assert.equal(bossSystem.canChallengeHiddenBoss('hidden_chaos_lord'), true, '50 dao fragments should unlock chaos lord');

  for (const boss of hidden) {
    assert.ok(Object.keys(bossSystem.getHiddenBossDrops(boss.id)).some(itemId => itemId.includes('mythic') && itemId.includes('blueprint')), `${boss.id} should drop a mythic blueprint`);
  }
});
