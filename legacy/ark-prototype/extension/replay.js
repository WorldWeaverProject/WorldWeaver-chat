/* 확정된 실행 결과를 표시용 카드로 변환한다. 시뮬레이션은 실행하지 않는다. */
"use strict";
const WWReplay = (() => {
  function stateLines(state) {
    return [`창고 식량 ${state.store.food}개`, ...state.agents.map(a => `${a.name} · 식량 ${a.inv.food}개 · 건강 ${a.health}`)];
  }
  function cards(result) {
    const names = new Map(result.initial.agents.map(a => [a.id, a.name]));
    const output = [{ title: "떠나기 전 · 당신의 선택", text: result.intervention.desc,
      lines: stateLines(result.afterChoice), reference: `개입 기록 ${result.intervention.id} · 개입 직후 상태` }];
    for (const event of result.replay.events) {
      const scene = event.type === "Scene" ? result.replay.scenes.find(s => s.id === event.scene) : null;
      output.push({ title: `${event.day}일째 ${event.block}`, text: event.desc,
        lines: scene ? scene.turns.map(t => `${names.get(t.who) || t.who}: “${t.say}”`) : [],
        reference: `사건 ${event.id}${scene ? ` · 장면 ${scene.id}` : ""} · 이 시점의 재고는 기록되지 않음` });
    }
    const changes = result.final.agents.map(a => {
      const before = result.initial.agents.find(x => x.id === a.id);
      return `${a.name} 건강 ${before.health} → ${a.health}`;
    });
    output.push({ title: "하루가 지난 뒤", text: "엔진이 확정한 하루 끝 상태입니다.",
      lines: [...stateLines(result.final), ...changes], reference: "초기 상태 initial · 최종 상태 final · 하루 끝 프레임" });
    return output;
  }
  return { cards };
})();
if (typeof module !== "undefined") module.exports = WWReplay;
