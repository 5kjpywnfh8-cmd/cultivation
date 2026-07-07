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

test('ancient trial is a reserved future dungeon and cannot be challenged in current phase', () => {
  const { createNewPlayerState } = loadTsModule('src/core/GameState.ts');
  const { EventBus } = loadTsModule('src/core/EventBus.ts');
  const { DungeonSystem } = loadTsModule('src/systems/DungeonSystem.ts');

  const state = createNewPlayerState();
  state.realm.level = 999;
  state.stats.attack = 100_000_000;
  state.stats.defense = 100_000_000;
  state.stats.hp = 100_000_000;

  const dungeonSystem = new DungeonSystem(state, new EventBus());
  const info = dungeonSystem.getDungeonInfo('ancientTrial');
  const listEntry = dungeonSystem.getDungeonList().find(dungeon => dungeon.id === 'ancientTrial');

  assert.equal(info?.reserved, true, '太古试炼必须标记为后续扩展预留');
  assert.equal(info?.available, false, '太古试炼当前阶段不能显示为可挑战');
  assert.match(info?.unavailableReason ?? '', /未开放|开发预留|后续扩展/, '不可用原因必须说明未开放/开发预留');
  assert.equal(listEntry?.reserved, true, '副本列表也要暴露预留状态供 UI 禁用');
  assert.equal(dungeonSystem.challengeDungeon('ancientTrial'), null, '预留副本不能通过系统接口挑战或发奖');
});

test('dungeon panel renders reserved copy instead of a normal unavailable state', () => {
  const dungeonPanel = readSource('src/ui/DungeonPanel.vue');

  assert.match(dungeonPanel, /reserved/, 'DungeonPanel should branch on reserved dungeon state');
  assert.match(dungeonPanel, /未开放|开发预留|后续扩展/, 'DungeonPanel should show reserved/open-later copy');
});
