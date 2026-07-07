import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = process.cwd();
const techTreePath = path.join(root, 'src/config/tech-tree.json');
const techTree = JSON.parse(fs.readFileSync(techTreePath, 'utf8'));
const nodes = techTree.nodes ?? {};

const DESIGN_FIXED_COUNTS = {
  gather: 10,
  production: 10,
  exploration: 10,
  combat: 10,
  building: 10,
  economy: 10,
  linkage: 15,
};
const DESIGN_INFINITE_COUNT = 6;
const DESIGN_BRANCHES = [...Object.keys(DESIGN_FIXED_COUNTS), 'infinite'];
const DEPRECATED_BRANCHES = new Set(['produce', 'explore']);

function nodeList() {
  return Object.entries(nodes).map(([key, node]) => ({ key, ...node }));
}

test('tech tree matches design node scale and branch ids', () => {
  const list = nodeList();
  const fixed = list.filter(node => node.branch !== 'infinite');
  const infinite = list.filter(node => node.branch === 'infinite');

  assert.equal(fixed.length, 75, 'design requires 75 fixed tech nodes');
  assert.equal(infinite.length, DESIGN_INFINITE_COUNT, 'design requires 6 infinite tech nodes');

  for (const branch of DESIGN_BRANCHES) {
    const count = list.filter(node => node.branch === branch).length;
    const expected = branch === 'infinite' ? DESIGN_INFINITE_COUNT : DESIGN_FIXED_COUNTS[branch];
    assert.equal(count, expected, `${branch} node count must match design`);
  }

  for (const node of list) {
    assert.ok(!DEPRECATED_BRANCHES.has(node.branch), `${node.id} uses deprecated branch id ${node.branch}`);
  }
});

test('tech tree nodes are auditable executable specs', () => {
  for (const node of nodeList()) {
    assert.equal(node.key, node.id, `${node.key} id must match object key`);
    assert.ok(DESIGN_BRANCHES.includes(node.branch), `${node.id} has unsupported branch ${node.branch}`);
    assert.equal(typeof node.name, 'string', `${node.id} requires name`);
    assert.ok(node.name.length > 0, `${node.id} requires non-empty name`);
    assert.equal(typeof node.description, 'string', `${node.id} requires description`);
    assert.ok(node.description.length > 0, `${node.id} requires non-empty description`);
    assert.equal(typeof node.tier, 'number', `${node.id} requires numeric tier`);
    assert.ok(node.tier >= 1, `${node.id} tier must be positive`);
    assert.ok(Number.isFinite(node.cost), `${node.id} requires legacy numeric cost`);
    assert.ok(Array.isArray(node.prerequisites), `${node.id} requires prerequisites array`);
    assert.equal(typeof node.effects, 'object', `${node.id} requires effects`);
    assert.ok(Object.keys(node.effects).length > 0, `${node.id} requires at least one effect`);
    assert.ok('unlockCondition' in node, `${node.id} requires unlockCondition`);

    for (const prereq of node.prerequisites) {
      assert.ok(nodes[prereq], `${node.id} prerequisite ${prereq} must exist`);
      assert.notEqual(prereq, node.id, `${node.id} cannot depend on itself`);
    }
  }
});

test('tech effect keys have consumers or reserved decisions', () => {
  const effectConsumers = techTree.effectConsumers ?? {};
  const effectKeys = new Set(nodeList().flatMap(node => Object.keys(node.effects)));

  for (const effectKey of effectKeys) {
    const entry = effectConsumers[effectKey];
    assert.ok(entry, `${effectKey} must have consumer mapping or reserved decision`);
    const hasConsumers = Array.isArray(entry.consumers) && entry.consumers.length > 0;
    const isReserved = entry.reserved === true && typeof entry.reason === 'string' && entry.reason.length > 0;
    assert.ok(hasConsumers || isReserved, `${effectKey} must list consumers or reserved reason`);
  }
});

test('infinite tech nodes are repeatable and scale with red crystals', () => {
  const infinite = nodeList().filter(node => node.branch === 'infinite');
  for (const node of infinite) {
    assert.equal(node.repeatable, true, `${node.id} must be repeatable`);
    assert.equal(node.maxLevel, null, `${node.id} maxLevel must be null for infinite research`);
    assert.ok(node.prerequisites.length > 0, `${node.id} must depend on a finite branch capstone`);
    assert.equal(node.costCrystal, 'red', `${node.id} must use red crystals`);
    assert.ok(node.costBase > 0, `${node.id} requires costBase`);
    assert.ok(node.costGrowth > 1, `${node.id} requires costGrowth > 1`);
  }
});
