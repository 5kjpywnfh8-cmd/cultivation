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
    const candidates = [basePath, `${basePath}.ts`, `${basePath}.json`, path.join(basePath, 'index.ts')];
    for (const candidate of candidates) {
      if (!fs.existsSync(candidate)) continue;
      if (candidate.endsWith('.json')) return JSON.parse(fs.readFileSync(candidate, 'utf8'));
      if (candidate.endsWith('.ts')) return loadTsModule(candidate);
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

function makeEquipment(id, slot, quality, extra = {}) {
  return {
    id,
    templateId: `template_${slot}`,
    name: `${quality}_${slot}`,
    slot,
    quality,
    level: 1,
    qualityLevel: quality === 'infinite' ? 1 : 0,
    enhanceLevel: 0,
    affixes: [],
    totalAffixSlots: 1,
    locked: false,
    acquiredAt: Date.now(),
    ...extra,
  };
}

function createSystems() {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { EquipmentSystem } = loadTsModule('src/systems/EquipmentSystem.ts');
  const { EnhanceSystem } = loadTsModule('src/systems/EnhanceSystem.ts');
  const enhanceConfig = JSON.parse(fs.readFileSync(path.join(root, 'src/config/enhance-config.json'), 'utf8'));
  const state = createNewPlayerState();
  const events = new EventBus();
  const templates = {
    template_weapon: {
      id: 'template_weapon',
      name: 'Test Weapon',
      slot: 'weapon',
      realm: '练气',
      requiredMaterials: { iron_ore: 10 },
      requiredStarCoins: 100,
    },
    template_armor: {
      id: 'template_armor',
      name: 'Test Armor',
      slot: 'armor',
      realm: '练气',
      requiredMaterials: { copper_ore: 8 },
      requiredStarCoins: 100,
    },
  };
  return {
    state,
    events,
    equipmentSystem: new EquipmentSystem(state, events, templates),
    enhanceSystem: new EnhanceSystem(state, events, enhanceConfig),
  };
}

test('equipment batch sell and dismantle return previewable gains and failure reasons', () => {
  const { state, equipmentSystem } = createSystems();
  const sellable = makeEquipment('sellable', 'weapon', 'common');
  const locked = makeEquipment('locked', 'armor', 'fine', { locked: true });
  const strengthened = makeEquipment('strengthened', 'weapon', 'common', { enhanceLevel: 3 });
  state.allEquipment = { sellable, locked, strengthened };

  const sellPreview = equipmentSystem.previewSell(['sellable', 'locked']);
  assert.equal(sellPreview.processedCount, 1);
  assert.equal(sellPreview.rewards.starCoins, 100);
  assert.equal(sellPreview.failed[0].equipmentId, 'locked');

  const sellResult = equipmentSystem.batchSell(['sellable', 'locked']);
  assert.equal(sellResult.processedCount, 1);
  assert.equal(state.currency.starCoins, 100);
  assert.equal(state.allEquipment.sellable, undefined);
  assert.ok(state.allEquipment.locked, 'locked equipment should be protected from batch sell');

  const dismantlePreview = equipmentSystem.previewDismantle(['strengthened']);
  assert.equal(dismantlePreview.processedCount, 1);
  assert.equal(dismantlePreview.rewards.items.iron_ore, 3);
  assert.ok((dismantlePreview.rewards.items.enhancementStone ?? 0) > 0, 'strengthened equipment should preview enhancement stone returns');

  const dismantleResult = equipmentSystem.batchDismantle(['strengthened']);
  assert.equal(dismantleResult.processedCount, 1);
  assert.equal(state.inventory.items.iron_ore.quantity, 3);
  assert.ok(state.inventory.items.enhancementStone.quantity > 0);
});

test('batch enhance targets a chosen level and reports costs, failures, and final levels', () => {
  const { state, enhanceSystem } = createSystems();
  const first = makeEquipment('first', 'weapon', 'common');
  const second = makeEquipment('second', 'armor', 'common', { enhanceLevel: 1 });
  state.allEquipment = { first, second };
  state.inventory.items.enhancementStone = { id: 'enhancementStone', name: 'Enhancement Stone', type: 'enhancementStone', quantity: 20, maxStack: 0 };
  state.currency.starCoins = 100000;

  const preview = enhanceSystem.previewBatchEnhance(['first', 'second'], 2);
  assert.equal(preview.targetLevel, 2);
  assert.equal(preview.totalAttempts, 3);
  assert.equal(preview.canStart, true);
  assert.ok(preview.totalCost.stones > 0);
  assert.ok(preview.totalCost.starCoins > 0);

  const originalRandom = Math.random;
  Math.random = () => 0;
  try {
    const result = enhanceSystem.batchEnhanceToLevel(['first', 'second'], 2);
    assert.equal(result.processedCount, 2);
    assert.equal(result.successfulAttempts, 3);
    assert.equal(state.allEquipment.first.enhanceLevel, 2);
    assert.equal(state.allEquipment.second.enhanceLevel, 2);
    assert.ok(result.cost.stones > 0);
  } finally {
    Math.random = originalRandom;
  }
});

test('auto cleanup is opt-in and protects locked worn strengthened set and stronger gear', () => {
  const { state, equipmentSystem } = createSystems();
  const worn = makeEquipment('worn', 'weapon', 'common', { enhanceLevel: 1 });
  const junk = makeEquipment('junk', 'armor', 'common');
  const locked = makeEquipment('locked', 'armor', 'common', { locked: true });
  const setPiece = makeEquipment('set_piece', 'armor', 'common', { setId: 'alloy' });
  const stronger = makeEquipment('stronger', 'weapon', 'legendary');
  state.allEquipment = { worn, junk, locked, [setPiece.id]: setPiece, stronger };
  state.equippedGear.weapon = 'worn';

  assert.equal(state.settings.equipmentAutoCleanup.enabled, false);
  assert.equal(equipmentSystem.applyAutoCleanup('junk'), null, 'auto cleanup should do nothing while disabled');

  equipmentSystem.updateAutoCleanupSettings({ enabled: true, mode: 'sell', maxQuality: 'common' });
  const result = equipmentSystem.applyAutoCleanup('junk');
  assert.equal(result?.processedCount, 1);
  assert.equal(state.allEquipment.junk, undefined);
  assert.equal(state.currency.starCoins, 100);
  assert.equal(state.equipmentOperationLog.at(-1).action, 'autoSell');

  for (const protectedId of ['locked', 'set_piece', 'stronger', 'worn']) {
    const cleanupResult = equipmentSystem.applyAutoCleanup(protectedId);
    assert.equal(cleanupResult, null, `${protectedId} should be protected from auto cleanup`);
    assert.ok(state.allEquipment[protectedId], `${protectedId} should remain in equipment inventory`);
  }
});
