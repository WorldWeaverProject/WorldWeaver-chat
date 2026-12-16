const assert = require('node:assert/strict');
const { createRunner } = require('../extension/simulation.js');
const { cards } = require('../extension/replay.js');
(async () => {
  for (const choice of ['distribute', 'reserve']) {
    const result = await createRunner().run({ runId: choice, choice, seed: 7, provider: 'mock' });
    const before = JSON.stringify(result);
    const actual = cards(result);
    assert.equal(actual.length, result.replay.events.length + 2);
    for (const event of result.replay.events) {
      assert.ok(actual.some(card => card.text === event.desc && card.reference.includes(event.id)));
    }
    const dialogue = result.replay.scenes.flatMap(s => s.turns.map(t => t.say));
    for (const card of actual.slice(1, -1)) for (const line of card.lines) {
      assert.ok(dialogue.some(say => line.endsWith(`“${say}”`)));
    }
    cards(result);
    assert.equal(JSON.stringify(result), before);
    const empty = structuredClone(result);
    empty.replay.events = []; empty.replay.scenes = [];
    assert.equal(cards(empty).length, 2);
  }
  console.log('PASS: 원본 사건·대사 참조, 빈 기록 2장면, 재생 시 원본 불변');
})().catch(e => { console.error(e); process.exitCode = 1; });
