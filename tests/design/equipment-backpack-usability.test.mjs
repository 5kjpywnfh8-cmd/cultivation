import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';
import ts from 'typescript';

const root = process.cwd();
const nodeRequire = createRequire(import.meta.url);
const moduleCache = new Map();

function readSource(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), 'utf8');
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

function makeEquipment(id, slot, quality, enhanceLevel = 0, acquiredAt = Date.now(), affixes = []) {
  return {
    id,
    templateId: `test_${slot}_${quality}`,
    name: `${quality}_${slot}`,
    slot,
    quality,
    qualityLevel: quality === 'infinite' ? 1 : 0,
    enhanceLevel,
    affixes,
    totalAffixSlots: Math.max(1, affixes.length),
    locked: false,
    acquiredAt,
  };
}

test('one-click best equip uses EquipmentSystem public API and keeps stronger equipped items', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { EquipmentSystem } = loadTsModule('src/systems/EquipmentSystem.ts');

  const state = createNewPlayerState();
  const equipmentSystem = new EquipmentSystem(state, new EventBus(), {});

  const weakWeapon = makeEquipment('weak_weapon', 'weapon', 'common', 0, 1);
  const strongWeapon = makeEquipment('strong_weapon', 'weapon', 'legendary', 0, 2);
  const strongArmor = makeEquipment('strong_armor', 'armor', 'rare', 5, 3);
  const weakArmor = makeEquipment('weak_armor', 'armor', 'common', 0, 4);
  const talisman = makeEquipment('open_talisman', 'talisman', 'rare', 0, 5);

  state.allEquipment = {
    [weakWeapon.id]: weakWeapon,
    [strongWeapon.id]: strongWeapon,
    [strongArmor.id]: strongArmor,
    [weakArmor.id]: weakArmor,
    [talisman.id]: talisman,
  };
  state.equippedGear.weapon = weakWeapon.id;
  state.equippedGear.armor = strongArmor.id;

  assert.equal(typeof equipmentSystem.equipBest, 'function', 'EquipmentSystem should expose equipBest() for one-click best gear');

  const result = equipmentSystem.equipBest();

  assert.equal(result.success, true);
  assert.equal(state.equippedGear.weapon, strongWeapon.id, 'weaker equipped weapon should be replaced by stronger backpack weapon');
  assert.equal(state.equippedGear.armor, strongArmor.id, 'already stronger equipped armor should not be downgraded');
  assert.equal(state.equippedGear.talisman, talisman.id, 'empty slot should equip the best available item');
  assert.equal(state.allEquipment[weakWeapon.id]?.id, weakWeapon.id, 'replaced equipment must remain in allEquipment');
});

test('equipment backpack UI exposes design-required filters, sorting, and full attribute labels', () => {
  const panel = readSource('src/ui/EquipmentPanel.vue');
  const app = readSource('src/App.vue');

  for (const label of ['筛选', '全部', '武器', '头盔', '铠甲', '护腕', '靴子', '法宝', '品质筛选']) {
    assert.match(panel, new RegExp(label), `equipment backpack should expose filter label: ${label}`);
  }
  assert.doesNotMatch(panel, /InventorySlotFilter\s*=\s*'all'\s*\|\s*'weapon'\s*\|\s*'armor'\s*\|\s*'accessory'/, 'inventory slot filter must not collapse six equipment slots into three groups');
  assert.match(panel, /inventorySlotFilter\.value\s*===\s*eq\.slot/, 'inventory slot filter should match every concrete equipment slot');

  for (const label of ['排序', '品质', '等级', '战力', '获取时间']) {
    assert.match(panel, new RegExp(label), `equipment backpack should expose sort label: ${label}`);
  }

  for (const label of ['攻击', '防御', '生命', '暴击率', '暴击伤害', '穿透', '闪避率', '星元获取', '采集速度', '生产速度', '掉率', '技能冷却', '技能伤害']) {
    assert.match(panel, new RegExp(label), `equipment attribute display should include ${label}`);
  }

  assert.match(panel, /visibleInventoryEquipments/, 'inventory list should render the filtered and sorted equipment collection');
  assert.match(app, /@equipBest="handleEquipBest"/, 'App.vue should connect the one-click best equip event to EquipmentSystem');
});

test('equipment backpack comparison uses the currently equipped item in the same slot', () => {
  const panel = readSource('src/ui/EquipmentPanel.vue');

  assert.match(
    panel,
    /const oldEq = props\.state\.equippedGear\[newEq\.slot\][\s\S]*props\.state\.allEquipment\[props\.state\.equippedGear\[newEq\.slot\]!\]/,
    'comparison should read the equipped item from equippedGear[newEq.slot]',
  );
  assert.match(
    panel,
    /function selectEquipment\(eqId: string\)\s*\{\s*selectedEquipmentId\.value = eqId;\s*openEquipmentOverlay\('detail'\);/,
    'clicking a backpack equipment item should select the item and open the centered detail modal',
  );
  assert.doesNotMatch(
    panel,
    /function selectEquipment\(eqId: string\)[\s\S]*selectedForCompare\.value = eqId/,
    'selecting a backpack item should not auto-open comparison',
  );
  assert.match(
    panel,
    /class="equipment-modal-backdrop"[\s\S]*comparison-panel/,
    'comparison details should render inside a modal or drawer surface',
  );
  assert.match(
    panel,
    /comparison\.oldEq\?\.name[\s\S]*comparison\.newEq\.name/,
    'comparison panel should render current equipment and backpack equipment names',
  );
});

test('equipment backpack rows defer actions to selected detail and modal surfaces', () => {
  const panel = readSource('src/ui/EquipmentPanel.vue');

  assert.doesNotMatch(panel, /class="equip-actions"/, 'backpack equipment rows should not render crowded inline actions');
  assert.match(panel, /type EquipmentOverlayMode = 'detail' \| 'compare' \| 'growth' \| 'sell' \| 'dismantle' \| null/, 'equipment modal state should include the detail surface');
  assert.match(panel, /class="equipment-detail-modal equipment-modal"/, 'selected equipment detail should render as a centered equipment-detail-modal');
  assert.match(panel, /class="equipment-card-preview"/, 'detail modal should include a stable equipment card preview');
  assert.match(panel, /class="equipment-core-stat-grid"/, 'detail modal should include a core attribute matrix');
  assert.match(panel, /class="equipment-affix-slots"/, 'detail modal should include affix slot display');
  assert.match(panel, /class="selected-equipment-action-grid"/, 'selected equipment detail should own the aligned action grid');
  for (const label of ['对比', '穿戴', '出售', '分解']) {
    assert.match(panel, new RegExp(label), `selected equipment action grid should expose ${label}`);
  }
  assert.match(panel, /class="btn detail-action btn-growth-entry"[\s\S]*openEquipmentOverlay\('growth'\)/, 'equipment growth should be an action inside the centered detail modal');
  assert.match(panel, /openEquipmentOverlay\('compare'\)/, 'compare action should open the compare modal');
  assert.match(panel, /openEquipmentOverlay\('growth'\)/, 'growth action should open the equipment growth modal');
  assert.match(panel, /openEquipmentOverlay\('sell'\)/, 'sell action should open a confirmation modal');
  assert.match(panel, /openEquipmentOverlay\('dismantle'\)/, 'dismantle action should open a confirmation modal');
  assert.match(panel, /\.equipment-modal-backdrop\s*\{[\s\S]*place-items:\s*center;/, 'modal backdrop should center equipment surfaces');
  assert.doesNotMatch(panel, /\.equipment-modal-backdrop\s*\{[\s\S]*align-items:\s*end;/, 'mobile equipment modal must not become a bottom sheet');
  assert.doesNotMatch(panel, /v-if="selectedEquipment" class="selected-equipment-detail"/, 'equipment details should not be duplicated as a page-inline detail block');
});

test('equipment backpack uses aligned square cards and detail modal separates main sub and affix attributes', () => {
  const panel = readSource('src/ui/EquipmentPanel.vue');

  assert.match(panel, /class="equipment-card-grid"/, 'backpack should render equipment as a stable grid of square cards');
  assert.match(panel, /\.equipment-card-grid\s*\{[\s\S]*grid-template-columns:\s*repeat\(auto-fill,\s*104px\)/, 'equipment grid should use compact fixed desktop square columns');
  assert.match(panel, /@media \(max-width: 768px\)[\s\S]*\.equipment-card-grid\s*\{[\s\S]*grid-template-columns:\s*repeat\(auto-fill,\s*92px\)/, 'mobile equipment grid should keep compact 92px square columns');
  assert.match(panel, /\.equipment-card-grid\s*\{[\s\S]*align-items:\s*start;/, 'equipment grid should align cards to the top');
  assert.match(panel, /class="slots-grid equipment-card-grid loadout-card-grid"/, 'worn gear should share the same compact square card grid as backpack');
  assert.match(panel, /class="equip-square-card loadout-square-card"/, 'worn gear cards should use the same square equipment card component style');
  assert.match(panel, /class="equip-square-card"/, 'each backpack item should be a compact square card');
  assert.match(panel, /\.equip-square-card\s*\{[\s\S]*aspect-ratio:\s*1\s*\/\s*1;/, 'backpack cards should be square');
  assert.match(panel, /\.equip-card-recommend\s*\{[\s\S]*position:\s*static;/, 'recommendation badge should not float over level or enhance text');
  assert.match(panel, /class="equip-card-power"/, 'compact card should expose combat power');
  assert.match(panel, /class="equip-card-score"/, 'compact card should expose score');
  assert.match(panel, /class="equip-card-name"/, 'compact card should expose equipment name');
  assert.match(panel, /class="equip-card-enhance"/, 'compact card should expose enhance level');
  assert.match(panel, /class="equip-card-level"/, 'compact card should expose equipment level');
  assert.match(panel, /class="equip-card-slot"/, 'compact card should expose equipment slot');
  assert.doesNotMatch(panel, /class="equip-stats"/, 'compact backpack cards should not render long attribute rows');

  assert.match(panel, /function getEquipmentLevel\(eq: Equipment\)/, 'UI should have a stable equipment level helper');
  assert.match(panel, /class="equipment-title-main-line"/, 'detail modal should put equipment name and main attribute on the same line');
  assert.match(panel, /class="equipment-level-line"/, 'detail modal should put enhance level and equipment level on the second line');
  assert.match(panel, /class="main-attribute-row"/, 'detail modal should mark the main attribute separately');
  assert.match(panel, /class="secondary-attribute-section"/, 'detail modal should separate secondary attributes');
  assert.match(panel, /class="detail-quality-score-row"/, 'detail modal should show quality and score in a dedicated aligned row');
  assert.match(panel, /class="extra-affix-section"/, 'detail modal should separate extra affixes from normal stats');
});

test('equipment page exposes batch operations, auto cleanup controls, and result feedback', () => {
  const panel = readSource('src/ui/EquipmentPanel.vue');

  assert.match(panel, /selectedEquipmentIds/, 'equipment page should track selected equipment ids for batch actions');
  assert.match(panel, /batchEnhanceTargetLevel/, 'batch enhance should expose a target level control');
  assert.match(panel, /previewBatchEnhance/, 'batch enhance should preview costs before execution');
  assert.match(panel, /batchEnhanceToLevel/, 'batch enhance should execute through EnhanceSystem public API');
  assert.match(panel, /previewSell/, 'batch sell should preview star coin gains through EquipmentSystem');
  assert.match(panel, /previewDismantle/, 'batch dismantle should preview returned items through EquipmentSystem');
  assert.match(panel, /batchSell/, 'batch sell should execute through EquipmentSystem public API');
  assert.match(panel, /batchDismantle/, 'batch dismantle should execute through EquipmentSystem public API');
  assert.match(panel, /autoCleanupSettings/, 'equipment page should expose auto sell/dismantle settings');
  assert.match(panel, /equipment-operation-result/, 'equipment page should show operation result feedback');
  assert.match(panel, /equipment-batch-toolbar/, 'equipment page should include a batch toolbar');
});

test('equipment stats are bounded by equipment level instead of drifting with player realm', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { EquipmentSystem } = loadTsModule('src/systems/EquipmentSystem.ts');

  const state = createNewPlayerState();
  const equipmentSystem = new EquipmentSystem(state, new EventBus(), {});

  const drop = equipmentSystem.generateRandomEquip('common', 1, 'weapon');
  assert.ok(drop, 'drop generation should create a weapon');
  assert.equal(drop.level, 1, 'dropped equipment should store its own equipment level');

  const initialStats = equipmentSystem.getEquipmentStats(drop.id);
  state.realm.realm = '金丹';
  state.realm.level = 30;
  state.baseStats = { attack: 3000, defense: 1500, hp: 11000 };
  const afterRealmChangeStats = equipmentSystem.getEquipmentStats(drop.id);

  assert.equal(afterRealmChangeStats.attack, initialStats.attack, 'equipment attack should stay tied to item level after player realm changes');
  assert.equal(afterRealmChangeStats.defense, initialStats.defense, 'equipment defense should stay tied to item level after player realm changes');
  assert.equal(afterRealmChangeStats.hp, initialStats.hp, 'equipment hp should stay tied to item level after player realm changes');
});

test('equipment page combines worn gear, backpack, comparison, and set bonuses without forge tab', () => {
  const panel = readSource('src/ui/EquipmentPanel.vue');
  const app = readSource('src/App.vue');

  assert.match(panel, /class="equipment-workbench"/, 'equipment page should render a single combined workbench');
  assert.match(panel, /class="workbench-loadout"/, 'equipped slots should stay in the same workbench as backpack');
  assert.match(panel, /class="workbench-inventory"/, 'backpack filters and equipment list should stay in the same workbench as worn gear');
  assert.match(panel, /class="loadout-set-effects"/, 'active set effects should be embedded in the worn gear area');
  assert.match(panel, /activeSetBonuses\?: ActiveSetBonus\[\]/, 'EquipmentPanel should accept active set bonuses');
  assert.match(panel, /allSetConfigs\?: SetConfig\[\]/, 'EquipmentPanel should accept all set configs for the set codex');
  assert.match(app, /:activeSetBonuses="setBonusSystem\.getActiveBonuses\(\)"/, 'App.vue should pass active set effects to EquipmentPanel');
  assert.match(app, /:allSetConfigs="setBonusSystem\.getAllSetConfigs\(\)"/, 'App.vue should pass all set configs to EquipmentPanel');

  assert.doesNotMatch(panel, /activeTab/, 'equipment page should not split worn gear and backpack into tabs');
  assert.doesNotMatch(panel, /<button class="tab"[\s\S]*锻造台/, 'equipment page should not expose a forge tab');
  assert.doesNotMatch(panel, /class="craft-section"/, 'forge station should not be rendered inside EquipmentPanel');
  assert.match(panel, /openForge/, 'equipment page should expose only a lightweight forge navigation event');
  assert.match(panel, /class="btn btn-secondary forge-entry"/, 'equipment page should provide a lightweight entry to production forging');
  assert.match(panel, /openForge/, 'equipment page forge entry should point away from the backpack workbench');
  assert.match(app, /@openForge="handleOpenEquipmentForge"/, 'App.vue should route the equipment forge entry');
  assert.match(app, /function handleOpenEquipmentForge\(\)[\s\S]*currentRoute\.value = 'production'/, 'equipment forge entry should navigate to production page');
});

test('equipment backpack selection exposes enhancement actions for backpack and worn gear', () => {
  const panel = readSource('src/ui/EquipmentPanel.vue');
  const app = readSource('src/App.vue');

  assert.match(panel, /enhanceSystem/, 'EquipmentPanel should receive EnhanceSystem for selected equipment enhancement info');
  assert.match(panel, /selectedEquipmentId/, 'EquipmentPanel should track the selected equipment from backpack or loadout');
  assert.match(panel, /selectedEquipmentEnhanceInfo/, 'selected equipment should expose enhance cost and success info');
  assert.match(panel, /emit\('enhance', selectedEquipment\.value\.id\)/, 'EquipmentPanel should emit enhance for the selected equipment');
  assert.match(panel, /@click="selectEquipment\(eq\.id\)"/, 'backpack equipment rows should select equipment for enhancement');
  assert.match(panel, /@click="item \? selectEquipment\(item\.id\) : focusSlot\(slot as EquipmentSlot\)"/, 'worn equipment slots should select equipment for enhancement while empty slots still filter');
  assert.match(panel, /equipment-detail-modal[\s\S]*selected-equipment-action-grid/, 'selected equipment detail modal should contain comparison and enhancement actions');
  assert.match(panel, /equipment-growth-modal equipment-modal[\s\S]*selectedEquipmentEnhanceInfo/, 'enhancement details should live in the centered equipment growth modal');
  assert.match(app, /<EquipmentPanel[\s\S]*:enhanceSystem="enhanceSystem"[\s\S]*@enhance="handleEnhance"/, 'App should wire EquipmentPanel enhancement to EnhanceSystem');
});

test('set codex is folded into equipment page and set route is removed', () => {
  const panel = readSource('src/ui/EquipmentPanel.vue');
  const app = readSource('src/App.vue');

  assert.match(panel, /class="set-codex-collapse"/, 'equipment page should render set codex as a collapsible section');
  assert.match(panel, /<summary[\s\S]*套装图鉴/, 'set codex should be folded by default using a summary header');
  assert.match(panel, /v-for="set in allSetConfigs"/, 'equipment set codex should render every set config');
  assert.match(panel, /set\.pieces\[2\][\s\S]*set\.pieces\[4\][\s\S]*set\.pieces\[6\]/, 'set codex should show 2/4/6 piece effects');

  assert.doesNotMatch(app, /import SetBonusPanel/, 'independent SetBonusPanel import should be removed');
  assert.doesNotMatch(app, /id:\s*'setBonus'/, 'main navigation should not expose an independent set bonus route');
  assert.doesNotMatch(app, /currentRoute === 'setBonus'/, 'App.vue should not render SetBonusPanel as an independent route');
});
