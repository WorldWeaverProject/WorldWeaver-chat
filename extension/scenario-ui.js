'use strict';
// E03-T03·T04: 시나리오 편집(추가·수정·삭제)과 실행 조건·예상량. branch.js의 화면 상태(storyInput, result, controller)를 함께 쓴다.
let project = null, activeScenarioId = null, projectResults = new Map(), committedScenarios = '', lastProjectResult = null, switchingScenario = false;
function setProjectStatus(message) { el('project-status').textContent = message; }
function activeScenario() { return project?.scenarios.find(s => s.id === activeScenarioId); }
// 편집 화면 → 프로젝트. 검증을 통과한 경우에만 반영하고, 시나리오 내용이 바뀌었으면 개정 번호를 올린다.
function draftProject() {
  const current = input(), s = activeScenario();
  const next = {id:s.id, title:el('scenario-title').value, opening:el('scenario-opening').value,
    player:{...current.story.player, role:el('scenario-role').value, goal:el('scenario-goal').value}, choices:current.choices,
    ...(current.eventRules?.length ? {eventRules:current.eventRules} : {})};
  const {dialogue, ...settings} = project.snapshot.settings;
  return WWProject.validate({...project, snapshot:{...project.snapshot, settings:{...settings, ...(current.story.dialogue ? {dialogue:current.story.dialogue} : {})}},
    scenarios:project.scenarios.map(x => x.id === s.id ? next : x)});
}
function commitActive() {
  if (!project || switchingScenario) return;
  const candidate = draftProject();
  const serialized = inputKey(candidate);
  if (serialized !== committedScenarios) { candidate.revision = project.revision + 1; committedScenarios = serialized; }
  project = candidate;
}
// 개정 번호는 시나리오 내용과 실행 조건(대화 방식 포함)이 바뀔 때 오른다.
function inputKey(p) { return JSON.stringify([p.scenarios, p.snapshot.settings]); }
function bumpRevision() { project.revision += 1; committedScenarios = inputKey(project); }
function refreshScenarioList() {
  const select = el('scenario-select'); select.replaceChildren();
  const targets = el('scenario-targets');
  targets.replaceChildren(node('legend', '실행할 시나리오 (기본은 편집 중인 시나리오 하나)'));
  for (const s of project.scenarios) {
    const option = node('option', `${s.id} · ${s.title}`); option.value = s.id; option.selected = s.id === activeScenarioId; select.append(option);
    const label = node('label'), box = node('input'); box.type = 'checkbox'; box.id = `target_${s.id}`; box.checked = project.selectedScenarioIds.includes(s.id);
    box.addEventListener('change', () => {
      const picked = project.scenarios.map(x => x.id).filter(id => id === s.id ? box.checked : project.selectedScenarioIds.includes(id));
      if (!picked.length) { box.checked = true; setProjectStatus('실행할 시나리오를 하나 이상 남겨 두세요.'); return; }
      project = {...project, selectedScenarioIds:picked}; estimate();
    });
    label.append(box, node('span', ` ${s.title}`)); targets.append(label);
  }
  select.value = activeScenarioId;
  el('delete-scenario').disabled = project.scenarios.length <= 1;
  el('add-scenario').disabled = project.scenarios.length >= WWProject.LIMITS.scenarios;
}
function showScenario(id) {
  const s = project.scenarios.find(x => x.id === id);
  activeScenarioId = id; switchingScenario = true;
  try {
    loadBranchInput(WWProject.scenarioInput(project, id), {keepProject:true});
    el('scenario-title').value = s.title; el('scenario-opening').value = s.opening; el('scenario-role').value = s.player.role; el('scenario-goal').value = s.player.goal;
  } finally { switchingScenario = false; }
  const saved = projectResults.get(id);
  result = saved ? saved.result : null; render(); el('save-result').disabled = !result;
  el('context').textContent = `${project.snapshot.plot.title} · 시나리오 ${s.title} · 시작: ${s.opening}`;
  refreshScenarioList(); estimate();
  setProjectStatus(`프로젝트 · 시나리오 ${project.scenarios.length}개 · 입력 개정 ${project.revision}` +
    (saved ? ` · 이 결과는 개정 ${saved.revision} 입력으로 실행했습니다${saved.revision !== project.revision ? '. 결과는 실행 당시 입력을 그대로 보관하며 이후 편집으로 바뀌지 않습니다' : ''}.` : ' · 이 시나리오의 결과 없음'));
}
function enterProject(next, results = new Map()) {
  project = next; projectResults = results; committedScenarios = inputKey(project);
  el('project-editor').hidden = false; el('convert-project').disabled = true;
  showScenario(project.selectedScenarioIds[0]);
}
globalThis.WWLoadProject = raw => {
  if (raw.format === WWProject.RESULT) {
    const loaded = WWProject.validateResult(raw), results = new Map();
    for (const entry of loaded.scenarios) results.set(entry.scenarioId, {revision:loaded.project.revision, result:entry.result});
    lastProjectResult = loaded; el('save-project-result').disabled = false;
    enterProject(loaded.project, results);
  } else { lastProjectResult = null; el('save-project-result').disabled = true; enterProject(WWProject.validate(raw)); }
  el('status').textContent = '프로젝트를 불러왔습니다. 시나리오와 선택, 실행 조건을 확인하세요.';
};
globalThis.WWLeaveProject = () => {
  project = null; activeScenarioId = null; projectResults = new Map(); lastProjectResult = null;
  el('project-editor').hidden = true; el('convert-project').disabled = !storyInput; el('save-project-result').disabled = true;
  setProjectStatus('단일 입력입니다. 시작 상황이 다른 시나리오를 함께 비교하려면 프로젝트로 변환하세요. 기존 입력 파일은 그대로 열립니다.');
};
globalThis.WWOnBranchResult = next => {
  if (!project) return;
  try { commitActive(); } catch { /* 화면 입력이 이미 실행 검증을 통과했으므로 여기서는 결과 보관만 한다. */ }
  projectResults.set(activeScenarioId, {revision:project.revision, result:next});
  setProjectStatus(`프로젝트 · 입력 개정 ${project.revision} · 시나리오 ${activeScenario().title}의 결과를 보관했습니다.`);
};
// E03-T04: 한도 검사와 예상 호출량(역할극·요약 분리). 기본 실행 대상은 고른 시나리오뿐이다.
// 대화 방식은 프로젝트 실행 조건(snapshot.settings.dialogue)에 저장한다.
globalThis.WWProjectDialogueChanged = () => {
  if (!project) return;
  try { commitActive(); setProjectStatus(`프로젝트 · 시나리오 ${project.scenarios.length}개 · 입력 개정 ${project.revision} · 대화 방식 ${project.snapshot.settings.dialogue === 'free' ? '자유' : '제한'}`); }
  catch (error) { setProjectStatus(error.message); }
};
globalThis.WWProjectEstimate = () => {
  if (!project) return false;
  if (switchingScenario) return true;
  const summaries = Boolean(el('summaries-enabled')?.checked);
  try {
    const draft = draftProject();
    const here = WWProject.estimate(draft, {scenarioIds:[activeScenarioId], summaries});
    const picked = WWProject.estimate(draft, {summaries});
    const L = WWProject.LIMITS;
    el('estimate').textContent = `한도 확인 통과 (시나리오 1~${L.scenarios} · 선택 ${L.choicesMin}~${L.choicesMax} · 반복 1~${L.runs} · 라운드 1~${L.rounds} · 인물 1~${L.characters}). ` +
      `편집 중 시나리오만: 선택 ${here.choices}개 × ${here.runs}회 × ${here.rounds}라운드 · 역할극 호출 ${here.rolePlayCalls}회 · 요약 호출 ${here.summaryCalls}회. ` +
      `고른 시나리오 ${picked.scenarios}개 실행: 역할극 호출 ${picked.rolePlayCalls}회 · 요약 호출 ${picked.summaryCalls}회 · ${picked.provider} / ${picked.model || '연결 점검'}${picked.provider === 'mock' ? ' (Mock 실제 호출 0회)' : ''}${dialogueNote(picked.rolePlayCalls)}. ${picked.note}`;
    el('run-project').disabled = Boolean(controller);
  } catch (error) {
    el('estimate').textContent = `실행 조건 확인 필요: ${error.message}`; el('run-project').disabled = true;
  }
  return true;
};
el('convert-project').addEventListener('click', () => {
  try {
    const converted = WWProject.fromBranchInput(input()), results = new Map();
    if (result && !result.continuations?.length) results.set('s1', {revision:1, result});
    enterProject(converted, results);
    el('status').textContent = '프로젝트로 변환했습니다. 원래 입력 파일은 바뀌지 않습니다.';
  } catch (error) { setProjectStatus(`변환 실패: ${error.message}`); }
});
el('scenario-select').addEventListener('change', () => {
  const target = el('scenario-select').value;
  try { commitActive(); showScenario(target); }
  catch (error) { el('scenario-select').value = activeScenarioId; setProjectStatus(`현재 시나리오를 저장하지 못했습니다: ${error.message}`); }
});
for (const [id, apply] of [['scenario-opening', (s, v) => ({...s, plot:{...s.plot, opening:v}})], ['scenario-role', (s, v) => ({...s, player:{...s.player, role:v}})], ['scenario-goal', (s, v) => ({...s, player:{...s.player, goal:v}})]])
  el(id).addEventListener('input', () => { if (project && storyInput) { storyInput = apply(storyInput, el(id).value); estimate(); } });
el('scenario-title').addEventListener('input', () => { if (project) estimate(); });
el('add-scenario').addEventListener('click', () => {
  try {
    commitActive();
    if (project.scenarios.length >= WWProject.LIMITS.scenarios) throw new Error(`시나리오는 최대 ${WWProject.LIMITS.scenarios}개입니다.`);
    let n = project.scenarios.length + 1; while (project.scenarios.some(s => s.id === `s${n}`)) n++;
    const base = activeScenario(), copy = structuredClone(base); delete copy.eventRules;
    copy.id = `s${n}`; copy.title = `${base.title} (새 시나리오)`;
    project = {...project, scenarios:[...project.scenarios, copy]}; bumpRevision();
    showScenario(copy.id);
    setProjectStatus(`시나리오 ${copy.id}를 추가했습니다. 시작 상황·플레이어·선택을 고쳐 쓰세요. (입력 개정 ${project.revision})`);
  } catch (error) { setProjectStatus(error.message); }
});
el('delete-scenario').addEventListener('click', () => {
  if (!project || project.scenarios.length <= 1) { setProjectStatus('시나리오는 최소 1개가 필요합니다.'); return; }
  const removed = activeScenarioId, rest = project.scenarios.filter(s => s.id !== removed);
  const selected = project.selectedScenarioIds.filter(id => id !== removed);
  project = {...project, scenarios:rest, selectedScenarioIds:selected.length ? selected : [rest[0].id]}; bumpRevision();
  projectResults.delete(removed);
  showScenario(project.selectedScenarioIds[0]);
  setProjectStatus(`시나리오 ${removed}를 삭제했습니다. 이미 저장한 결과 파일은 바뀌지 않습니다. (입력 개정 ${project.revision})`);
});
el('save-project').addEventListener('click', () => {
  try { commitActive(); save(project, 'worldweaver-project.json'); setProjectStatus(`프로젝트 저장을 요청했습니다 (입력 개정 ${project.revision}).`); }
  catch (error) { setProjectStatus(`저장 실패: ${error.message}`); }
});
el('save-project-result').addEventListener('click', () => { if (lastProjectResult) save(lastProjectResult, 'worldweaver-project-result.json'); });
el('summaries-enabled')?.addEventListener('change', estimate);
// 고른 시나리오를 순서대로 실행한다. 실행 중에는 다시 누를 수 없고, 중단하면 남은 시나리오는 시작하지 않는다.
el('run-project').addEventListener('click', async () => {
  if (controller || !project) return;
  try { commitActive(); } catch (error) { setProjectStatus(`실행 전 확인: ${error.message}`); return; }
  controller = new AbortController();
  const controls = [...document.querySelectorAll('input,textarea,button,select')].filter(control => control !== el('stop'));
  const disabled = controls.map(control => control.disabled); controls.forEach(control => { control.disabled = true; }); el('stop').disabled = false;
  const label = {waiting:'대기', running:'진행', complete:'완료', failed:'실패', cancelled:'취소'};
  try {
    const finished = await WWProject.run(project, {signal:controller.signal,
      onQueue:queue => setProjectStatus(`실행 큐 · ${queue.map(q => `${q.scenarioId} ${label[q.status]}`).join(' · ')}`),
      onProgress:p => { el('status').textContent = `시나리오 ${p.scenarioId} · 선택 ${p.choiceId} · ${p.calls}/${p.total}행동 기록`; }});
    lastProjectResult = finished;
    for (const entry of finished.scenarios) projectResults.set(entry.scenarioId, {revision:finished.project.revision, result:entry.result});
    showScenario(finished.scenarios.some(e => e.scenarioId === activeScenarioId) ? activeScenarioId : finished.queue[0].scenarioId);
    setProjectStatus(`프로젝트 실행 ${finished.status} · ${finished.queue.map(q => `${q.scenarioId} ${label[q.status]}${q.reason ? `(${q.reason})` : ''}`).join(' · ')}`);
    el('status').textContent = `${finished.status} · 결과는 가능한 전개 표본입니다.`;
  } catch (error) { el('status').textContent = error.message; }
  finally {
    controls.forEach((control, i) => { control.disabled = disabled[i]; }); el('stop').disabled = true;
    el('save-project-result').disabled = !lastProjectResult; el('save-result').disabled = !result; controller = null; estimate();
  }
});
globalThis.WWScenarioUIReady = true;
// E05-T04: 상세 패널에 현재 시나리오를 함께 표시한다.
globalThis.WWActiveScenarioLabel = () => project && activeScenario() ? `시나리오 ${activeScenario().id} · ${activeScenario().title} · ` : '';
