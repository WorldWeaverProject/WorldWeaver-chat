/* 확장 전용 실행 경계. vendor 엔진은 수정하지 않는다. */
"use strict";
const WWExtension = (() => {
  const engine = typeof module !== "undefined" ? require("./vendor/engine.js") : WW;
  const copy = value => structuredClone(value);
  function scenario() {
    const world = copy(engine.PRESET_WORLD);
    world.name = "아크 · 보급이 멈춘 하루";
    world.premise = "보급 작업이 하루 중단됐다. 윤서와 하린에게 식량이 없다. 공동 창고의 식량 두 개를 지금 나눌지 보관할지 결정한다.";
    world.agents = world.agents.filter(a => ["yunseo", "harin"].includes(a.id));
    world.store.keeper = "harin";
    world.store.initial = { food: 2, o2: 0, parts: 0 };
    world.sites = [];
    world.projects = [];
    for (const agent of world.agents) {
      agent.inv = { food: 0, o2: 1, parts: 0 };
      agent.duties = "오늘은 생산이 중단되어 일해서 물자를 얻을 수 없다.";
    }
    return world;
  }
  function snapshot(sim) {
    return { day: sim.S.day, store: copy(sim.S.store), agents: sim.S.agents.map(a => ({ id: a.id, name: a.name,
      inv: copy(a.inv), health: a.health, state: a.state })) };
  }
  function validate(input) {
    if (!input || !["distribute", "reserve"].includes(input.choice)) throw new Error("배급 또는 비축을 선택하세요.");
    if (!Number.isSafeInteger(input.seed) || input.seed < 1 || input.seed > 4294967295) throw new Error("시드는 1~4294967295 정수여야 합니다.");
    if (input.provider !== "mock") throw new Error("현재 연결된 공급자는 시험용 Mock뿐입니다.");
    if (typeof input.runId !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(input.runId)) throw new Error("실행 ID가 올바르지 않습니다.");
  }
  function applyChoice(world, choice) {
    const moves = [];
    if (choice === "distribute") {
      const targets = world.agents;
      if (targets.length !== 2 || new Set(targets.map(a => a.id)).size !== 2) throw new Error("배급 대상이 올바르지 않습니다.");
      if (world.store.initial.food < targets.length) throw new Error("창고 식량이 부족합니다.");
      for (const agent of targets) {
        world.store.initial.food -= 1;
        agent.inv.food += 1;
        moves.push({ from: "store", to: agent.id, resource: "food", amount: 1 });
      }
    }
    return { id: "choice_1", day: 0, type: "PlayerChoice", choice, moves,
      desc: choice === "distribute" ? "창고 식량 2개를 윤서와 하린에게 1개씩 배급했다." : "창고 식량 2개를 비축하기로 했다." };
  }
  function createRunner() {
    const receipts = new Map();
    const pending = new Set();
    return { async run(input, { signal } = {}) {
      validate(input);
      const key = JSON.stringify([input.choice, input.seed, input.provider]);
      const old = receipts.get(input.runId);
      if (old) {
        if (old.key !== key) throw new Error("같은 실행 ID로 다른 선택을 실행할 수 없습니다.");
        return copy(old.result);
      }
      if (pending.has(input.runId)) throw new Error("이미 진행 중인 실행입니다.");
      const checkCancelled = () => { if (signal?.aborted) { const e = new Error("실행을 취소했습니다."); e.name = "AbortError"; throw e; } };
      checkCancelled();
      pending.add(input.runId);
      try {
        const world = scenario();
        const config = { days: 1, seed: input.seed, provider: "mock", abnormal: 0, scenesPerDay: 1, logPrompts: false };
        const initial = snapshot(engine.createSim(world, config));
        const intervention = applyChoice(world, input.choice);
        const sim = engine.createSim(world, config, { onEvent: checkCancelled, onDayStart: checkCancelled });
        const afterChoice = snapshot(sim);
        await sim.step();
        checkCancelled();
        const result = { format: "worldweaver.extension-run", version: "0.1", scenarioVersion: "ark-shortage-0.1",
          runId: input.runId, input: copy(input), initial, intervention, afterChoice,
          final: snapshot(sim), ledger: copy(sim.S.ledger), replay: copy(sim.replayPack()) };
        receipts.set(input.runId, { key, result: copy(result) });
        // 패널을 열어 둔 동안의 최근 실행만 보관한다.
        if (receipts.size > 20) receipts.delete(receipts.keys().next().value);
        return result;
      } finally { pending.delete(input.runId); }
    } };
  }
  function summary(result) {
    const names = { distribute: "배급", reserve: "비축" };
    const lines = [result.intervention.desc, `하루 끝 창고 식량: ${result.final.store.food}개`];
    for (const a of result.final.agents) lines.push(`${a.name}: 식량 ${a.inv.food}개 · 건강 ${a.health}`);
    return `${names[result.input.choice]} 결과 (시험용 Mock)\n${lines.join("\n")}`;
  }
  return { createRunner, summary };
})();
if (typeof module !== "undefined") module.exports = WWExtension;
