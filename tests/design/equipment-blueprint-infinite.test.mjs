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

function addItem(state, id, quantity, type = 'resource') {
  state.inventory.items[id] = {
    id,
    name: id,
    type,
    quantity,
    maxStack: 0,
  };
}

function createEquipmentTestRig() {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { AffixSystem } = loadTsModule('src/systems/AffixSystem.ts');
  const { EquipmentSystem } = loadTsModule('src/systems/EquipmentSystem.ts');
  const { ShopSystem } = loadTsModule('src/systems/ShopSystem.ts');

  const state = createNewPlayerState();
  const events = new EventBus();
  const affixes = new AffixSystem(state, events);
  const equipment = new EquipmentSystem(state, events, readConfig('equipment-templates').templates, affixes);
  const shop = new ShopSystem(state, events, readConfig('shop-config').categories);
  return { state, equipment, shop };
}

test('daoYun mythic set blueprint purchased from shop can craft mythic set gear', () => {
  const { state, equipment, shop } = createEquipmentTestRig();
  state.currency.daoYun = 25;
  state.currency.starCoins = 1_000_000;
  addItem(state, 'hundun_alloy', 3);
  addItem(state, 'chaos_stone', 5);

  assert.equal(shop.buyDaoYunItem('mythic_set_blueprint'), true, 'daoYun shop should sell the mythic set blueprint');
  assert.equal(equipment.canUseMythicSetBlueprint('chaos_sword'), true, 'purchased blueprint should be recognized by EquipmentSystem');

  const crafted = equipment.craft('chaos_sword', { qualityMode: 'mythicSetBlueprint' });

  assert.ok(crafted, 'mythic set blueprint should craft eligible set equipment');
  assert.equal(crafted.quality, 'mythic');
  assert.equal(crafted.totalAffixSlots, 5, 'mythic crafted gear should use quality-derived five slots');
});

test('daoYun mythic catalyst goods feed the mythic catalyst crafting mode', () => {
  const { state, equipment, shop } = createEquipmentTestRig();
  state.currency.daoYun = 15;
  state.currency.starCoins = 1_000_000;
  addItem(state, 'blueprint_chaos_set', 1, 'blueprint');
  addItem(state, 'hundun_alloy', 3);
  addItem(state, 'chaos_stone', 5);

  assert.equal(shop.buyDaoYunItem('mythic_catalyst'), true, 'daoYun shop should sell catalyst materials');
  assert.equal(state.inventory.items.catalyst.quantity, 3, 'mythic catalyst purchase must grant the exact crafting cost');

  const crafted = equipment.craft('chaos_sword', { qualityMode: 'mythicCatalyst' });

  assert.ok(crafted, 'mythic catalyst should be consumable by crafting');
  assert.equal(crafted.quality, 'mythic');
  assert.equal(state.inventory.items.catalyst, undefined, 'mythic catalyst crafting should consume all three catalysts');
});

test('infinite quality starts at level 1 formula and upgrades through public API', () => {
  const { state, equipment } = createEquipmentTestRig();
  state.cycle.endlessUnlocked = true;
  addItem(state, 'chaos_origin', 1);
  addItem(state, 'catalyst', 1);

  const infinite = equipment.generateRandomEquip('infinite', 61, 'weapon');
  assert.ok(infinite);
  state.equippedGear.weapon = infinite.id;
  equipment.recalculatePlayerStats();

  assert.equal(infinite.qualityLevel, 1, 'infinite gear must start at quality level 1');
  assert.deepEqual(equipment.calculateEquipStats('infinite', 'weapon', 1), {
    attack: 22,
    defense: 0,
    hp: 0,
  });

  const upgraded = equipment.upgradeInfiniteQuality(infinite.id);
  assert.equal(upgraded.success, true);
  assert.equal(upgraded.newLevel, 2);
  assert.equal(equipment.getInfiniteQualityLevel(infinite.id), 2);
  assert.deepEqual(equipment.calculateEquipStats('infinite', 'weapon', 2), {
    attack: 30,
    defense: 0,
    hp: 0,
  });
});
