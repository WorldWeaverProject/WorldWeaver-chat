// 제품 기능이 아닌 재사용 가능성 조사. 내부 상태 주입 실험은 공개 API로 간주하지 않는다.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const WW = require('../extension/vendor/engine.js');
const cfg = { days: 1, seed: 7, provider: 'mock', logPrompts: false };
const summary = sim => ({ day: sim.S.day, events: sim.S.events.length, scenes: sim.S.scenes.length,
  store: sim.S.store, agents: sim.S.agents.map(a => ({ id: a.id, inv: a.inv, health: a.health })),
  eventTypes: sim.S.events.map(e => e.type) });
(async () => {
  const report = { engineVersion: WW.ENGINE_VERSION, checks: {} };
  const baseline = WW.createSim(WW.PRESET_WORLD, cfg);
  await baseline.step();
  report.checks.baseline = summary(baseline);
  assert.ok(baseline.S.events.every(e => typeof e.desc === 'string' && e.text === undefined));
  report.checks.eventFields = Object.keys(baseline.S.events[0]);

  const two = WW.clone(WW.PRESET_WORLD);
  two.agents = two.agents.filter(a => ['yunseo', 'harin'].includes(a.id));
  two.store.keeper = 'harin';
  const runs = [];
  for (const seed of [7, 8, 9]) {
    const sim = WW.createSim(two, { ...cfg, seed });
    await sim.step();
    assert.equal(sim.S.agents.length, 2);
    assert.equal(sim.S.frames.length, 1);
    runs.push({ seed, ...summary(sim) });
  }
  report.checks.twoAgents = runs;

  // 선택을 구현한 것이 아니라, 초기 자원 재분배만으로 차이가 나는지 보는 통제 실험.
  const outcomes = [];
  for (const distribute of [false, true]) {
    const w = WW.clone(two);
    w.projects = []; w.sites = [];
    w.store.initial = { food: 2, o2: 0, parts: 0 };
    for (const a of w.agents) a.inv = { food: 0, o2: 1, parts: 0 };
    if (distribute) { w.store.initial.food = 0; for (const a of w.agents) a.inv.food = 1; }
    const sim = WW.createSim(w, { ...cfg, abnormal: 0, scenesPerDay: 0,
      provider: 'controlled-test', askFn: async () => ({ 속마음: '검증용 고정 응답', 선택: '잔다' }) });
    await sim.step();
    assert.deepEqual(sim.S.agents.map(a => a.health), distribute ? [100, 100] : [85, 85]);
    outcomes.push({ mode: distribute ? '초기 상태에서 배급' : '초기 상태에서 비축', ...summary(sim) });
  }
  report.checks.controlledInitialAllocation = outcomes;

  const missing = WW.createSim(WW.PRESET_WORLD, { ...cfg, provider: 'ollama', model: 'not-connected' });
  await missing.step();
  assert.deepEqual(missing.S.events, baseline.S.events);
  assert.equal(missing.replayPack().run.provider, 'ollama');
  report.checks.missingProviderFunction = { sameEventsAsMock: true, recordedProvider: missing.replayPack().run.provider };

  let calls = 0;
  const failed = WW.createSim(WW.PRESET_WORLD, { ...cfg, provider: 'controlled-failure', maxFailStreak: 1,
    askFn: async () => { calls++; throw new Error('검증용 공급자 실패'); } });
  const before = structuredClone(failed.S);
  await assert.rejects(failed.step(), e => e.rolledBack === true && e.code === 'provider_down');
  assert.deepEqual(failed.S, before);
  failed.cfg.provider = 'mock';
  await failed.step();
  assert.deepEqual(failed.S.events, baseline.S.events);
  report.checks.rollback = { attempts: calls, restoredWholeState: true, resumedEventsMatchBaseline: true };

  const invalid = WW.createSim(WW.PRESET_WORLD, { ...cfg, provider: 'invalid-object-test',
    askFn: async () => ({}) });
  await invalid.step();
  report.checks.invalidProviderObject = { fails: invalid.S.m.fails, calls: invalid.S.m.calls, events: invalid.S.events };
  assert.equal(invalid.S.m.fails, 0);
  assert.ok(invalid.S.m.calls > 0);

  // 기존 배급제를 내부 상태에 주입해 기록에 무엇이 남는지만 조사한다.
  const ration = WW.createSim(two, { ...cfg, abnormal: 0, scenesPerDay: 0 });
  ration.S.rules.push({ id: 'audit_ration', key: 'ration', text: '내부 주입 검증용', day: 0 });
  await ration.step();
  const rationLedger = ration.S.ledger.filter(l => l.why.startsWith('ration-'));
  assert.ok(rationLedger.length > 0);
  const pack = ration.replayPack();
  report.checks.internalRationProbe = { ledger: rationLedger, eventTypes: pack.events.map(e => e.type),
    replayIncludesLedger: Object.hasOwn(pack, 'ledger'), sceneCount: pack.scenes.length };
  assert.equal(Object.hasOwn(pack, 'ledger'), false);

  fs.mkdirSync(path.join(__dirname, '../docs/verification'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, '../docs/verification/engine-feasibility.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
})().catch(e => { console.error(e); process.exitCode = 1; });
