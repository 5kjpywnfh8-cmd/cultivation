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

function installLocalStorage() {
  const store = new Map();
  globalThis.localStorage = {
    get length() {
      return store.size;
    },
    key(index) {
      return Array.from(store.keys())[index] ?? null;
    },
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };
  return store;
}

test('save always runs the unified prepare-save hook before serializing state', () => {
  installLocalStorage();
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { SaveSystem } = loadTsModule('src/systems/SaveSystem.ts');

  const state = createNewPlayerState();
  const saveSystem = new SaveSystem(state, new EventBus());

  let beforeSaveCalls = 0;
  saveSystem.setBeforeSaveHook(() => {
    beforeSaveCalls += 1;
    state.inventory.items.before_save_marker = {
      id: 'before_save_marker',
      name: 'Before Save Marker',
      type: 'resource',
      quantity: 1,
      maxStack: 1,
    };
  });

  assert.equal(saveSystem.save(), true);

  const saved = JSON.parse(localStorage.getItem('xingyan_xiantu_save'));
  assert.equal(beforeSaveCalls, 1, 'direct save() must not bypass before-save synchronization');
  assert.equal(saved.inventory.items.before_save_marker.quantity, 1, 'serialized save must include state written by the hook');
  assert.ok(saved.lastOnlineAt > 0, 'prepareSave must refresh lastOnlineAt for all save entries');
});

test('checksum mismatch refuses the corrupted main save and restores the latest valid backup', () => {
  installLocalStorage();
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { SaveSystem } = loadTsModule('src/systems/SaveSystem.ts');

  const state = createNewPlayerState();
  state.currency.starCoins = 777;
  const saveSystem = new SaveSystem(state, new EventBus());
  assert.equal(saveSystem.save(), true);

  const corrupted = JSON.parse(localStorage.getItem('xingyan_xiantu_save'));
  corrupted.currency.starCoins = 999999;
  localStorage.setItem('xingyan_xiantu_save', JSON.stringify(corrupted));

  const loaded = saveSystem.load();

  assert.ok(loaded, 'load should enter backup recovery instead of accepting corrupted data');
  assert.equal(loaded.currency.starCoins, 777, 'checksum mismatch must restore the valid backup value');
});

test('deleteSave removes main save, checksum, and every timestamped backup', () => {
  installLocalStorage();
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { SaveSystem } = loadTsModule('src/systems/SaveSystem.ts');

  const realNow = Date.now;
  let now = 10_000;
  Date.now = () => now;

  try {
    const state = createNewPlayerState();
    const saveSystem = new SaveSystem(state, new EventBus());

    assert.equal(saveSystem.save(), true);
    now += 1_000;
    assert.equal(saveSystem.save(), true);

    assert.ok(localStorage.getItem('xingyan_xiantu_save'), 'main save should exist before deletion');
    assert.ok(localStorage.getItem('xingyan_checksum'), 'checksum should exist before deletion');
    assert.ok(
      Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index))
        .some(key => key?.startsWith('xingyan_backup_')),
      'backup saves should exist before deletion',
    );

    saveSystem.deleteSave();

    const remainingKeys = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index));
    assert.equal(localStorage.getItem('xingyan_xiantu_save'), null);
    assert.equal(localStorage.getItem('xingyan_checksum'), null);
    assert.equal(remainingKeys.some(key => key?.startsWith('xingyan_backup_')), false);
  } finally {
    Date.now = realNow;
  }
});
