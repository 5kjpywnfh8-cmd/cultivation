import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = process.cwd();

function readConfig(name) {
  return JSON.parse(fs.readFileSync(path.join(root, 'src/config', `${name}.json`), 'utf8'));
}

test('all configured bosses are executable combat specs', () => {
  const monsterConfig = readConfig('monster-templates');
  const bosses = Object.values(monsterConfig.bosses);

  assert.ok(bosses.length >= 10, 'Phase 1-5 boss coverage should include the configured planet bosses');

  for (const boss of bosses) {
    assert.equal(boss.type, 'boss', `${boss.id} must be typed as boss`);
    assert.ok(boss.planet, `${boss.id} must declare its planet`);
    assert.ok(Number.isFinite(boss.level) && boss.level > 0, `${boss.id} must have a positive level`);
    assert.ok(Number.isFinite(boss.stats?.attack) && boss.stats.attack > 0, `${boss.id} must have attack`);
    assert.ok(Number.isFinite(boss.stats?.defense) && boss.stats.defense >= 0, `${boss.id} must have defense`);
    assert.ok(Number.isFinite(boss.stats?.hp) && boss.stats.hp > 0, `${boss.id} must have hp`);
    assert.ok(Number.isFinite(boss.stats?.critRate) && boss.stats.critRate >= 0.10 && boss.stats.critRate <= 0.35, `${boss.id} must have designed critRate`);
    assert.ok(Number.isFinite(boss.stats?.critDamage) && boss.stats.critDamage >= 0.30 && boss.stats.critDamage <= 0.80, `${boss.id} must have designed critDamage`);
    assert.ok(Array.isArray(boss.skills) && boss.skills.length > 0, `${boss.id} must have configured skills`);
    assert.ok(Array.isArray(boss.drops) && boss.drops.length > 0, `${boss.id} must have configured drops`);
    assert.ok(Number.isFinite(boss.refreshInterval) && boss.refreshInterval > 0, `${boss.id} must have refresh interval`);
    assert.ok(boss.unlockCondition && typeof boss.unlockCondition === 'object', `${boss.id} must have unlock condition`);

    for (const skill of boss.skills) {
      assert.ok(skill.id && skill.name, `${boss.id} skill must have id and name`);
      assert.ok(Number.isFinite(skill.cooldown) && skill.cooldown >= 0, `${boss.id}/${skill.id} must have cooldown`);
      assert.ok(Number.isFinite(skill.priority), `${boss.id}/${skill.id} must have priority`);
    }

    for (const drop of boss.drops) {
      assert.ok(drop.id, `${boss.id} drop must have id`);
      assert.ok(Number.isFinite(drop.chance) && drop.chance > 0 && drop.chance <= 1, `${boss.id}/${drop.id} must have chance`);
      assert.ok(Number.isFinite(drop.min) && Number.isFinite(drop.max), `${boss.id}/${drop.id} must have min/max`);
      assert.ok(drop.min > 0 && drop.max >= drop.min, `${boss.id}/${drop.id} must have valid amount range`);
    }
  }
});

test('mineral beast ground slam uses the designed knockback effect', () => {
  const monsterConfig = readConfig('monster-templates');
  const mineralBosses = ['xuantie_behemoth', 'xuantie_behemoth_true'];

  for (const bossId of mineralBosses) {
    const boss = monsterConfig.bosses[bossId];
    assert.ok(boss, `${bossId} must exist`);

    const groundSlam = boss.skills.find(skill => skill.id === 'ground_slam');
    assert.ok(groundSlam, `${bossId} must configure ground_slam`);
    assert.equal(groundSlam.effectType, 'knockback', `${bossId} ground_slam must follow the design knockback effect`);
  }
});
