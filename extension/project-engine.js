/* E03 분기 프로젝트 계약(worldweaver.project v1.0).
   한 플롯 스냅샷 아래 시나리오 1~3개를 두고, 시나리오마다 시작 상황·플레이어·선택 2~3개를 따로 보관한다.
   실행은 시나리오별로 기존 branch-input v1.0을 만들어 같은 실행기로 돌린다. 기존 v1.0 파일은 그대로 열리며,
   프로젝트로 바꿀 때는 fromBranchInput으로 명시 변환한다(자동 변환 없음). */
'use strict';
const WWProject = (() => {
  const story = typeof module !== 'undefined' ? require('./story-engine.js') : WWStory;
  const branch = typeof module !== 'undefined' ? require('./branch-engine.js') : WWBranch;
  const FORMAT = 'worldweaver.project', RESULT = 'worldweaver.project-result', VERSION = '1.0';
  const LIMITS = Object.freeze({scenarios:3, choicesMin:2, choicesMax:3, runs:3, rounds:8, characters:3});
  const ID = /^[a-zA-Z0-9_-]{1,80}$/;
  const STATES = Object.freeze(['waiting','running','complete','failed','cancelled']);
  const clone = value => structuredClone(value);
  const fail = message => { throw new Error(message); };
  const text = (value, name, max, required = true) => {
    if (typeof value !== 'string' || value.length > max || (required && !value.trim())) fail(`${name} 입력을 확인하세요 (최대 ${max}자).`);
  };

  // 시나리오 하나를 기존 실행 입력(branch-input v1.0)으로 만든다. 다른 시나리오의 내용은 넣지 않는다.
  function scenarioInput(project, scenarioId) {
    const scenario = project.scenarios.find(s => s.id === scenarioId);
    if (!scenario) fail(`시나리오 ${scenarioId}를 찾지 못했습니다.`);
    const {snapshot} = project;
    return {format:'worldweaver.branch-input', version:'1.0',
      story:{format:'worldweaver.story-input', version:'1.0', ...(snapshot.source ? {source:clone(snapshot.source)} : {}),
        plot:{title:snapshot.plot.title, premise:snapshot.plot.premise, narrator:snapshot.plot.narrator || '', opening:scenario.opening, characters:clone(snapshot.plot.characters)},
        player:clone(scenario.player), runs:snapshot.settings.runs, rounds:snapshot.settings.rounds, seed:snapshot.settings.seed, provider:clone(snapshot.settings.provider), ...(snapshot.settings.dialogue ? {dialogue:snapshot.settings.dialogue} : {})},
      choices:clone(scenario.choices), ...(scenario.eventRules?.length ? {eventRules:clone(scenario.eventRules)} : {})};
  }

  function validate(raw) {
    if (raw?.format !== FORMAT) fail('분기 프로젝트 형식이 아닙니다 (format: worldweaver.project).');
    if (raw.version !== VERSION) fail(`지원하지 않는 프로젝트 버전입니다: ${raw.version} (지원: ${VERSION}).`);
    const project = clone(raw);
    if (!Number.isInteger(project.revision) || project.revision < 1) fail('입력 개정 번호(revision)는 1 이상의 정수여야 합니다.');
    const snap = project.snapshot;
    if (!snap || typeof snap !== 'object' || Array.isArray(snap)) fail('플롯 스냅샷(snapshot)이 없습니다.');
    if (typeof snap.id !== 'string' || !ID.test(snap.id)) fail('스냅샷 ID를 확인하세요.');
    if (!snap.plot || !snap.settings) fail('스냅샷에 plot과 settings가 필요합니다.');
    if (snap.source !== undefined && (typeof snap.source !== 'object' || snap.source === null || Array.isArray(snap.source))) fail('스냅샷 출처(source)는 객체여야 합니다.');
    if (!Array.isArray(project.scenarios) || project.scenarios.length < 1 || project.scenarios.length > LIMITS.scenarios) fail(`시나리오는 1~${LIMITS.scenarios}개입니다.`);
    const ids = new Set();
    for (const scenario of project.scenarios) {
      if (!scenario || typeof scenario.id !== 'string' || !ID.test(scenario.id)) fail('시나리오 ID를 확인하세요.');
      if (ids.has(scenario.id)) fail(`시나리오 ID가 중복됐습니다: ${scenario.id}`);
      ids.add(scenario.id);
      text(scenario.title, `시나리오 ${scenario.id} 제목`, 200);
      // 선택 수·ID 중복·승인 사건의 선택 참조·라운드는 기존 실행 입력 검증기로 같은 규칙을 적용한다.
      try { branch.validate(scenarioInput(project, scenario.id)); }
      catch (error) { fail(`시나리오 ${scenario.id}: ${error.message}`); }
    }
    if (!Array.isArray(project.selectedScenarioIds) || !project.selectedScenarioIds.length || new Set(project.selectedScenarioIds).size !== project.selectedScenarioIds.length) fail('실행할 시나리오를 하나 이상, 중복 없이 고르세요.');
    for (const id of project.selectedScenarioIds) if (!ids.has(id)) fail(`실행할 시나리오 참조가 끊어졌습니다: ${id}`);
    return project;
  }

  // 기존 branch-input v1.0 → 프로젝트(시나리오 1개). 사용자가 요청할 때만 호출한다.
  function fromBranchInput(raw, {snapshotId = 'snapshot_1', scenarioId = 's1', title} = {}) {
    const input = branch.validate(raw);
    const s = input.story;
    return validate({format:FORMAT, version:VERSION, revision:1,
      snapshot:{id:snapshotId, ...(s.source ? {source:s.source} : {}), plot:{title:s.plot.title, premise:s.plot.premise, narrator:s.plot.narrator || '', characters:s.plot.characters},
        settings:{runs:s.runs, rounds:s.rounds, seed:s.seed, provider:s.provider, ...(s.dialogue ? {dialogue:s.dialogue} : {})}},
      scenarios:[{id:scenarioId, title:title || s.plot.title, opening:s.plot.opening, player:s.player, choices:input.choices, ...(input.eventRules?.length ? {eventRules:input.eventRules} : {})}],
      selectedScenarioIds:[scenarioId]});
  }

  // 실행량: 역할극 호출과 요약 호출을 나눠 보여 준다. 첫 선택은 사용자가 고정하므로 모델 호출이 아니다.
  function estimate(raw, {scenarioIds, summaries = false} = {}) {
    const project = validate(raw);
    const targets = scenarioIds || project.selectedScenarioIds;
    for (const id of targets) if (!project.scenarios.some(s => s.id === id)) fail(`실행할 시나리오 참조가 끊어졌습니다: ${id}`);
    const {runs, rounds, provider} = project.snapshot.settings, actors = project.snapshot.plot.characters.length + 1;
    let choices = 0;
    for (const id of targets) choices += project.scenarios.find(s => s.id === id).choices.length;
    const slots = choices * runs * rounds * actors, fixed = choices * runs;
    const summaryCalls = summaries ? choices * runs : 0;
    return {scenarios:targets.length, choices, runs, rounds, actors, slots, fixedChoices:fixed, rolePlayCalls:slots - fixed,
      summaryCalls, totalCalls:slots - fixed + summaryCalls, provider:provider.kind, model:provider.model || '',
      note:'같은 대사·행동 반복 시 재요청, 설정 검증 거절 시 재작성 호출이 더해질 수 있습니다.'};
  }

  // 시나리오별 순차 큐. 대기→진행→완료/실패/취소를 따로 기록하고, 중단하면 남은 대기 항목은 시작하지 않는다.
  async function run(raw, {scenarioIds, signal, generate, review, onProgress = () => {}, onQueue = () => {}} = {}) {
    const project = validate(raw);
    const targets = scenarioIds || project.selectedScenarioIds;
    for (const id of targets) if (!project.scenarios.some(s => s.id === id)) fail(`실행할 시나리오 참조가 끊어졌습니다: ${id}`);
    const result = {format:RESULT, version:VERSION, project, startedAt:new Date().toISOString(), status:'running',
      queue:targets.map(id => ({scenarioId:id, status:'waiting'})), scenarios:[]};
    onQueue(clone(result.queue));
    for (const item of result.queue) {
      if (signal?.aborted || result.status !== 'running') { item.status = 'cancelled'; item.reason = signal?.aborted ? '사용자 중단으로 시작하지 않음' : '앞선 시나리오가 완료되지 않아 시작하지 않음'; continue; }
      item.status = 'running'; onQueue(clone(result.queue));
      const outcome = await branch.run(scenarioInput(project, item.scenarioId), {signal, generate, review, onProgress:p => onProgress({...p, scenarioId:item.scenarioId})});
      result.scenarios.push({scenarioId:item.scenarioId, result:outcome});
      item.status = outcome.status;
      if (outcome.status !== 'complete') result.status = outcome.status;
      onQueue(clone(result.queue));
    }
    if (result.status === 'running') result.status = 'complete';
    result.completedAt = new Date().toISOString();
    return result;
  }

  function validateResult(raw) {
    if (raw?.format !== RESULT) fail('분기 프로젝트 결과 형식이 아닙니다.');
    if (raw.version !== VERSION) fail(`지원하지 않는 결과 버전입니다: ${raw.version}`);
    const project = validate(raw.project);
    if (!['complete','failed','cancelled'].includes(raw.status)) fail('결과 상태를 확인하세요.');
    if (!Array.isArray(raw.queue) || !Array.isArray(raw.scenarios)) fail('실행 큐와 시나리오 결과가 필요합니다.');
    const queued = new Set();
    for (const item of raw.queue) {
      if (!project.scenarios.some(s => s.id === item?.scenarioId) || queued.has(item.scenarioId)) fail('실행 큐의 시나리오 참조가 잘못되었습니다.');
      if (!STATES.includes(item.status) || item.status === 'waiting' || item.status === 'running') fail('끝난 결과에 대기·진행 중 항목이 남아 있습니다.');
      queued.add(item.scenarioId);
    }
    const seen = new Set();
    for (const entry of raw.scenarios) {
      const item = raw.queue.find(q => q.scenarioId === entry?.scenarioId);
      if (!item || seen.has(entry.scenarioId)) fail('시나리오 결과 참조가 잘못되었습니다.');
      seen.add(entry.scenarioId);
      const result = branch.validateResult(entry.result);
      if (JSON.stringify(result.input) !== JSON.stringify(branch.validate(scenarioInput(project, entry.scenarioId)))) fail(`시나리오 ${entry.scenarioId}의 실행 입력이 프로젝트 개정본과 일치하지 않습니다.`);
      if (result.status !== item.status) fail(`시나리오 ${entry.scenarioId}의 상태가 큐와 다릅니다.`);
    }
    for (const item of raw.queue) if (item.status !== 'cancelled' && !seen.has(item.scenarioId)) fail(`시나리오 ${item.scenarioId}의 결과가 없습니다.`);
    if (raw.status === 'complete' && raw.queue.some(q => q.status !== 'complete')) fail('완료 결과에 끝나지 않은 시나리오가 있습니다.');
    return clone(raw);
  }

  return {FORMAT, RESULT, VERSION, LIMITS, STATES, validate, scenarioInput, fromBranchInput, estimate, run, validateResult};
})();
if (typeof module !== 'undefined') module.exports = WWProject;
