const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createRunner } = require('../extension/simulation.js');
const input = (choice, seed = 7, runId = `${choice}-${seed}`) => ({ runId, choice, seed, provider: 'mock' });
(async () => {
  const runner = createRunner();
  const comparisons = [];
  for (const seed of [7, 8, 9]) {
    const distribute = await runner.run(input('distribute', seed));
    const reserve = await runner.run(input('reserve', seed));
    assert.deepEqual(distribute.initial, reserve.initial);
    assert.equal(distribute.initial.store.food, 2);
    assert.equal(distribute.intervention.moves.length, 2);
    assert.equal(reserve.intervention.moves.length, 0);
    for (const r of [distribute, reserve]) {
      const count = s => s.store.food + s.agents.reduce((n, a) => n + a.inv.food, 0);
      assert.equal(count(r.initial), count(r.afterChoice));
      assert.equal(r.final.day, 1);
      assert.equal(r.replay.frames.length, 1);
      const consumed = r.final.agents.filter(a => a.health === 100).length;
      assert.equal(count(r.initial) - count(r.final), consumed);
      assert.ok(r.final.agents.every(a => a.inv.food >= 0));
    }
    assert.ok(distribute.final.agents.every(a => a.health === 100));
    const repeated = await runner.run(input('distribute', seed));
    assert.deepEqual(repeated, distribute);
    repeated.final.store.food = 999;
    assert.equal((await runner.run(input('distribute', seed))).final.store.food, 0);
    comparisons.push({ seed, distribute: distribute.final, reserve: reserve.final,
      reserveEvents: reserve.replay.events, intervention: distribute.intervention });
  }
  await assert.rejects(runner.run(input('reserve', 7, 'distribute-7')), /다른 선택/);
  for (const change of [{ provider: 'ollama' }, { choice: 'other' }, { seed: NaN }, { seed: 0 }, { seed: 1.5 }, { runId: '' }]) {
    await assert.rejects(runner.run({ ...input('reserve'), ...change }));
  }
  const controller = new AbortController();
  const cancelled = runner.run(input('reserve', 7, 'cancelled'), { signal: controller.signal });
  controller.abort();
  await assert.rejects(cancelled, e => e.name === 'AbortError');
  assert.equal((await runner.run(input('reserve', 7, 'cancelled'))).final.day, 1);
  const first = runner.run(input('reserve', 7, 'parallel'));
  await assert.rejects(runner.run(input('reserve', 7, 'parallel')), /진행 중/);
  await first;
  fs.writeFileSync(require('node:path').join(__dirname, '../docs/verification/choice-comparison.json'), JSON.stringify(comparisons, null, 2));
  console.log('PASS: 3개 시드 양쪽 선택·수량 보존·중복 실행·오류 입력·취소 후 재시도');
})().catch(e => { console.error(e); process.exitCode = 1; });
