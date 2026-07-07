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

function getDaoYunSkillItems(shopConfig) {
  return Object.values(shopConfig.categories)
    .filter(category => category.currency === 'daoYun')
    .flatMap(category => Object.values(category.items ?? {}))
    .filter(item => item.type === 'skill');
}

test('dao yun palace skill goods explicitly reference real skills and are learnable after purchase', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { ShopSystem } = loadTsModule('src/systems/ShopSystem.ts');
  const { SkillSystem } = loadTsModule('src/systems/SkillSystem.ts');

  const shopConfig = readConfig('shop-config');
  const skillConfig = readConfig('skill-templates').skills;
  const skillItems = getDaoYunSkillItems(shopConfig);

  assert.ok(skillItems.length > 0, 'dao yun palace should contain configured ultimate skill goods');

  for (const item of skillItems) {
    assert.equal(typeof item.skillId, 'string', `${item.id} must explicitly declare skillId`);
    assert.ok(skillConfig[item.skillId], `${item.id} skillId must exist in skill-templates.json`);

    const state = createNewPlayerState();
    state.realm.level = Math.max(61, item.unlockCondition?.level ?? 1);
    state.currency.starCoins = 10_000_000;
    state.currency.spiritStones = 10_000;
    state.currency.daoYun = 10_000;

    const events = new EventBus();
    const shopSystem = new ShopSystem(state, events, shopConfig.categories);
    const skillSystem = new SkillSystem(state, events, skillConfig);

    const purchased = item.price?.daoYun ? shopSystem.buyDaoYunItem(item.id) : shopSystem.buy(item.id);
    assert.equal(purchased, true, `${item.id} should be purchasable when unlocked and funded`);

    const bookId = `skill_book_${item.skillId}`;
    assert.equal(state.inventory.items[bookId]?.quantity, 1, `${item.id} should grant the learnable book ${bookId}`);
    assert.equal(skillSystem.learnSkill(item.skillId), true, `${item.id} book should be consumable by SkillSystem.learnSkill`);
    assert.equal(state.skills[item.skillId]?.status, 'learned', `${item.skillId} should become learned`);
  }
});
