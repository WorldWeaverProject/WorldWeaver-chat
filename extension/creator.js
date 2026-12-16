"use strict";
const $ = id => document.getElementById(id);
let captureSource = null;
let characterSeq = 0;
let controller = null;
let batch = null;
const rowData = new Map();
function addCharacter(character = {}) {
  if (rowData.size >= 3) throw new Error('현재 주요 캐릭터는 3명까지 지원합니다.');
  const key = `row_${++characterSeq}`;
  const section = document.createElement('fieldset');
  const legend = document.createElement('legend'); legend.textContent = '캐릭터 설정'; section.append(legend);
  const name = document.createElement('input'); name.value = character.name || ''; name.maxLength = 100;
  const description = document.createElement('textarea'); description.value = character.description || ''; description.rows = 4; description.maxLength = 6000;
  name.id = `${key}_name`; description.id = `${key}_description`;
  const nameLabel = document.createElement('label'); nameLabel.htmlFor = name.id; nameLabel.textContent = '이름';
  const descLabel = document.createElement('label'); descLabel.htmlFor = description.id; descLabel.textContent = '성격·동기·자신만 아는 사실';
  const remove = document.createElement('button'); remove.textContent = '이 캐릭터 제외'; remove.type = 'button';
  remove.addEventListener('click', () => { section.remove(); rowData.delete(key); });
  section.append(nameLabel, name, descLabel, description, remove); $('characters').append(section);
  rowData.set(key, { id: character.id || key, name, description });
}
function readInput() {
  return WWStory.validate({ format: 'worldweaver.story-input', version: '1.0', source: captureSource,
    plot: { title: $('title').value, premise: $('premise').value, narrator: $('narrator').value, opening: $('opening').value,
      characters: [...rowData.values()].map(c => ({ id: c.id, name: c.name.value, description: c.description.value })) },
    player: { role: $('player-role').value, goal: $('player-goal').value, style: $('style').value },
    runs: Number($('runs').value), rounds: Number($('rounds').value), seed: Number($('seed').value),
    provider: { kind: $('provider').value, model: $('model').value } });
}
function setPlot(plot) {
  if (plot.characters.length > 3) throw new Error('현재 3명까지 지원합니다. 가져올 캐릭터 범위를 줄여주세요.');
  $('title').value = plot.title; $('premise').value = plot.premise; $('narrator').value = plot.narrator;
  $('opening').value = plot.opening;
  rowData.clear(); $('characters').replaceChildren();
  for (const c of plot.characters) addCharacter(c);
}
function saveJSON(value, name) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a'); link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function report(error) { $('run-status').textContent = error.message || String(error); }
$('add-character').addEventListener('click', () => { try { addCharacter(); } catch (e) { report(e); } });
$('capture').addEventListener('click', async () => {
  try {
    if (!globalThis.chrome?.scripting) throw new Error('Chrome에 설치한 확장 패널에서 가져오기를 실행하세요.');
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error('활성 탭을 찾지 못했습니다.');
    const captures = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: captureCreatorPage });
    const source = captures[0]?.result;
    if (!source) throw new Error('페이지 정보를 가져오지 못했습니다.');
    const plot = WWStory.normalizeCapture(source);
    setPlot(plot); captureSource = { plotId: source.plotId, capturedAt: source.capturedAt, scope: source.scope };
    $('capture-status').textContent = `현재 화면에서 ${source.characters.length}명 가져옴. ${source.warnings.join(' ')}`;
  } catch (error) { $('capture-status').textContent = `가져오기 실패: ${error.message}`; }
});
$('input-file').addEventListener('change', async event => {
  try {
    const file = event.target.files[0]; if (!file) return;
    if (file.size > 200000) throw new Error('입력 파일은 200KB 이하여야 합니다.');
    const input = WWStory.validate(JSON.parse(await file.text()));
    setPlot(input.plot); captureSource = input.source || null;
    $('player-role').value = input.player.role; $('player-goal').value = input.player.goal; $('style').value = input.player.style;
    for (const key of ['runs', 'rounds', 'seed']) $(key).value = input[key];
    $('provider').value = input.provider.kind; $('model').value = input.provider.model || '';
    $('capture-status').textContent = '저장한 입력을 불러왔습니다. 현재 제타 편집기 내용과 다를 수 있습니다.';
  } catch (e) { report(e); } finally { event.target.value = ''; }
});
$('export-input').addEventListener('click', () => { try { saveJSON(readInput(), 'worldweaver-story-input.json'); } catch (e) { report(e); } });
function renderBatch() {
  $('results').replaceChildren();
  if (!batch) return;
  for (const run of batch.runs) {
    const section = document.createElement('section');
    const title = document.createElement('h2'); title.textContent = `${batch.input.plot.title} · ${run.id} · seed ${run.seed} · ${run.status}`;
    section.append(title);
    const context = document.createElement('p');
    context.textContent = `${batch.input.provider.kind} · ${batch.input.player.style} · 실행 시점의 입력 기준 (현재 편집값과 다를 수 있음)`;
    section.append(context);
    if (run.error) { const error = document.createElement('p'); error.textContent = run.error; section.append(error); }
    for (const turn of run.turns) {
      const detail = document.createElement('details');
      const label = document.createElement('summary'); label.textContent = `${turn.round}라운드 · ${turn.name}: ${turn.action}`;
      const say = document.createElement('p'); say.textContent = turn.say;
      const ref = document.createElement('small'); ref.textContent = `${turn.id} · AI 역할극 / 행동의 물리적 결과 미판정`;
      detail.append(label, say, ref); section.append(detail);
    }
    $('results').append(section);
  }
}
$('run-batch').addEventListener('click', async () => {
  if (controller) return;
  let input;
  try { input = readInput(); } catch (e) { report(e); return; }
  controller = new AbortController(); batch = null;
  $('results').replaceChildren(); $('export-batch').disabled = true;
  const lock = [...document.querySelectorAll('input,textarea,select,button')].filter(e => e !== $('cancel'));
  const oldStates = lock.map(e => e.disabled);
  lock.forEach(e => { e.disabled = true; }); $('cancel').disabled = false;
  const total = input.runs * input.rounds * (input.plot.characters.length + 1);
  $('run-status').textContent = `${input.runs}회 · 총 ${total}턴 시작 · ${input.provider.kind}`;
  try {
    batch = await WWStory.runBatch(input, { signal: controller.signal, onProgress: p => {
      $('run-status').textContent = `${p.run}/${input.runs}회 · ${p.round}라운드 · ${p.calls}/${p.total}턴 완료`;
    } });
    renderBatch();
    $('run-status').textContent = `${batch.status} · ${batch.runs.filter(r => r.status === 'complete').length}/${input.runs}회 완료 · ${input.provider.kind}`;
  } catch (e) { report(e); }
  finally {
    lock.forEach((e, i) => { e.disabled = oldStates[i]; });
    $('cancel').disabled = true; $('export-batch').disabled = !batch; controller = null;
  }
});
$('cancel').addEventListener('click', () => controller?.abort());
$('export-batch').addEventListener('click', () => { if (batch) saveJSON(batch, 'worldweaver-story-batch.json'); });
addCharacter();
