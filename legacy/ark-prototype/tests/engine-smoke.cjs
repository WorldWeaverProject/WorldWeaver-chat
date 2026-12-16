// 복사한 실제 엔진이 하루 진행 후 재생 가능한 결과를 내보내는지 확인한다.
const assert = require("node:assert/strict");
const WW = require("../extension/vendor/engine.js");
(async () => {
  const sim = WW.createSim(WW.PRESET_WORLD, { days: 1, seed: 7, provider: "mock", logPrompts: false });
  await sim.step();
  const replay = sim.replayPack();
  assert.equal(sim.S.day, 1);
  assert.equal(replay.frames.length, 1);
  assert.equal(replay.run.provider, "mock");
  assert.ok(replay.events.length > 0);
  const again = WW.createSim(WW.PRESET_WORLD, { days: 1, seed: 7, provider: "mock", logPrompts: false });
  await again.step();
  assert.deepEqual(replay.events, again.replayPack().events);
  console.log(`PASS: ${WW.ENGINE_VERSION}, 하루, ${replay.events.length}개 사건, 동일 시드 재현`);
})().catch(error => { console.error(error); process.exitCode = 1; });
