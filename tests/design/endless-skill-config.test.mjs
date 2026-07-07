import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';
import ts from 'typescript';

const root = process.cwd();
const nodeRequire = createRequire(import.meta.url);
const moduleCache = new Map();

function readConfig(name) {
  return JSON.parse(fs.readFileSync(path.join(root, 'src/config', `${name}.json`), 'utf8'));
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

const EXPECTED_ENDLESS_SKILLS = {
  endless_slash: {
    name: '无尽斩',
    type: 'active',
    floor: 100,
    cooldown: 20,
    damageMultiplier: 20,
    maxEvolutionLevel: 10,
    effects: {},
    maxEvolutionEffects: { damageMultiplier: 50, trueDamage: true },
  },
  endless_shield: {
    name: '无尽护盾',
    type: 'active',
    floor: 200,
    cooldown: 45,
    damageMultiplier: 0,
    maxEvolutionLevel: 10,
    effects: { shield: 1, shieldDuration: 10 },
    maxEvolutionEffects: { shield: 2, shieldDuration: 15 },
  },
  endless_regen: {
    name: '无尽回复',
    type: 'active',
    floor: 500,
    cooldown: 60,
    damageMultiplier: 0,
    maxEvolutionLevel: 10,
    effects: { regenPctPerSecond: 0.1, regenDuration: 10 },
    maxEvolutionEffects: { regenPctPerSecond: 0.2, regenDuration: 15 },
  },
  endless_power: {
    name: '无尽之力',
    type: 'active',
    floor: 1000,
    cooldown: 90,
    damageMultiplier: 0,
    maxEvolutionLevel: 10,
    effects: { allStatsBuff: 0.5, buffDuration: 30 },
    maxEvolutionEffects: { allStatsBuff: 1, buffDuration: 45 },
  },
  endless_domain: {
    name: '无尽领域',
    type: 'active',
    floor: 2000,
    cooldown: 60,
    damageMultiplier: 15,
    maxEvolutionLevel: 10,
    effects: { areaDamage: true },
    maxEvolutionEffects: { damageMultiplier: 30, defenseReduction: 0.3, debuffDuration: 10 },
  },
  endless_reincarnation: {
    name: '无尽轮回',
    type: 'passive',
    floor: 5000,
    cooldown: 1800,
    damageMultiplier: 0,
    maxEvolutionLevel: 5,
    effects: { revive: true, reviveHeal: 1 },
    maxEvolutionEffects: { invulnerableDuration: 5, allStatsBuff: 0.5, buffDuration: 30 },
  },
  endless_eternal: {
    name: '无尽永恒',
    type: 'active',
    floor: 10000,
    cooldown: 180,
    damageMultiplier: 0,
    maxEvolutionLevel: 5,
    effects: { allStatsMultiplier: 2, buffDuration: 60 },
    maxEvolutionEffects: { allStatsMultiplier: 3, buffDuration: 90, controlImmune: true },
  },
};

test('endless exclusive skills match design table ids, cooldowns, effects and evolution caps', () => {
  const skills = readConfig('skill-templates').skills;
  const endlessIds = Object.keys(skills).filter(id => id.startsWith('endless'));

  assert.deepEqual(endlessIds, Object.keys(EXPECTED_ENDLESS_SKILLS), 'endless skills must use the seven stable ASCII ids from the design contract');
  assert.equal(skills['endless轮回'], undefined, 'legacy non-ASCII endless skill id must not remain in config');

  for (const [skillId, expected] of Object.entries(EXPECTED_ENDLESS_SKILLS)) {
    const skill = skills[skillId];
    assert.ok(skill, `${skillId} must exist`);
    assert.equal(skill.id, skillId, `${skillId} id must match key`);
    assert.equal(skill.name, expected.name, `${skillId} name`);
    assert.equal(skill.type, expected.type, `${skillId} type`);
    assert.equal(skill.unlockCondition?.endlessFloor, expected.floor, `${skillId} unlock floor`);
    assert.equal(skill.cooldown, expected.cooldown, `${skillId} cooldown`);
    assert.equal(skill.damageMultiplier ?? 0, expected.damageMultiplier, `${skillId} damage multiplier`);
    assert.equal(skill.maxEvolutionLevel, expected.maxEvolutionLevel, `${skillId} max evolution level`);
    assert.deepEqual(skill.effects ?? {}, expected.effects, `${skillId} base effects`);
    assert.deepEqual(skill.maxEvolutionEffects ?? {}, expected.maxEvolutionEffects, `${skillId} max evolution effects`);
  }
});

test('endless evolution caps and legacy reincarnation id migration are enforced through SkillSystem', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { SkillSystem } = loadTsModule('src/systems/SkillSystem.ts');
  const skillConfig = readConfig('skill-templates').skills;

  const state = createNewPlayerState();
  state.unlockedPassiveSlots = 1;
  state.skills['endless轮回'] = {
    id: 'endless轮回',
    name: '无尽轮回',
    type: 'passive',
    status: 'learned',
    trainLevel: 0,
    evolutionLevel: 3,
    fragmentCount: 0,
    fragmentRequired: 0,
    cooldownEndsAt: 0,
  };
  state.passiveSkillSlots[0] = 'endless轮回';

  const skillSystem = new SkillSystem(state, new EventBus(), skillConfig);
  assert.equal(state.skills['endless轮回'], undefined, 'legacy skill state should be migrated away');
  assert.equal(state.skills.endless_reincarnation?.status, 'learned', 'new endless reincarnation state should be preserved');
  assert.equal(state.skills.endless_reincarnation?.evolutionLevel, 3, 'migration must preserve evolution level');
  assert.equal(state.passiveSkillSlots[0], 'endless_reincarnation', 'equipped passive slot should be migrated');

  state.skills.endless_reincarnation.evolutionLevel = 5;
  state.inventory.items.evolution_essence = {
    id: 'evolution_essence',
    name: '进化精华',
    type: 'material',
    quantity: 999,
    maxStack: 9999,
  };
  state.currency.starCoins = 999_999_999;

  const info = skillSystem.getEvolutionInfo('endless_reincarnation');
  assert.equal(info?.maxLevel, 5, 'SkillSystem should expose the configured cap');
  assert.equal(info?.canEvolve, false, 'skills at configured cap cannot evolve further');
  assert.equal(skillSystem.evolveSkill('endless_reincarnation'), null, 'evolveSkill must reject capped endless skills');
});
