"use strict";
const $ = selector => document.querySelector(selector);
const runner = WWExtension.createRunner();
let result = null;
let busy = false;
let cards = [];
let position = 0;
function showCard() {
  const card = cards[position];
  $("#replay").hidden = !card;
  $("#previous").disabled = !card || position === 0;
  $("#next").disabled = !card || position === cards.length - 1;
  $("#restart").disabled = !card || position === 0;
  if (!card) return;
  $("#position").textContent = `${position + 1} / ${cards.length} 장면 · 확정 기록 재생`;
  $("#scene-title").textContent = card.title;
  $("#scene-text").textContent = card.text;
  $("#reference").textContent = card.reference;
  $("#scene-lines").replaceChildren();
  for (const line of card.lines) {
    const item = document.createElement("li");
    item.textContent = line;
    $("#scene-lines").append(item);
  }
}
$("#previous").addEventListener("click", () => { if (position > 0) { position--; showCard(); } });
$("#next").addEventListener("click", () => { if (position < cards.length - 1) { position++; showCard(); } });
$("#restart").addEventListener("click", () => { position = 0; showCard(); });
$("#run").addEventListener("click", async () => {
  if (busy) return;
  busy = true;
  for (const id of ["#run", "#choice", "#seed", "#download", "#copy"]) $(id).disabled = true;
  result = null;
  cards = [];
  position = 0;
  showCard();
  $("#events").replaceChildren();
  $("#summary").textContent = "";
  $("#status").textContent = "선택을 반영해 하루를 진행하고 있습니다…";
  try {
    result = await runner.run({ runId: crypto.randomUUID(), choice: $("#choice").value,
      seed: Number($("#seed").value), provider: "mock" });
    cards = WWReplay.cards(result);
    showCard();
    for (const event of [result.intervention, ...result.replay.events]) {
      const item = document.createElement("li");
      item.textContent = `${event.day === 0 ? "떠나기 전" : event.block} · ${event.desc}`;
      $("#events").append(item);
    }
    $("#summary").textContent = WWExtension.summary(result);
    $("#status").textContent = `하루 실행 완료 · 시험용 Mock · 엔진 ${result.replay.engineVersion}`;
    $("#download").disabled = false;
    $("#copy").disabled = false;
  } catch (error) {
    $("#status").textContent = `실행 실패: ${error.message}`;
  } finally {
    busy = false;
    for (const id of ["#run", "#choice", "#seed"]) $(id).disabled = false;
  }
});
$("#copy").addEventListener("click", async () => {
  if (!result) return;
  try { await navigator.clipboard.writeText(WWExtension.summary(result)); $("#status").textContent = "결과를 복사했습니다."; }
  catch { $("#status").textContent = "복사하지 못했습니다. 아래 결과 문장을 직접 선택해 복사하세요."; }
});
$("#download").addEventListener("click", () => {
  if (!result) return;
  const url = URL.createObjectURL(new Blob([JSON.stringify(result, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `worldweaver-${result.input.choice}-${result.input.seed}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
