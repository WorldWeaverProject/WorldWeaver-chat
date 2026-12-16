/* 선택 비교용 독립 계약. 기존 story-input v1은 변경하지 않는다. */
'use strict';
const WWBranch = (() => {
  const story = typeof module !== 'undefined' ? require('./story-engine.js') : WWStory;
  const clone = value => structuredClone(value);
  function validate(raw) {
    if (raw?.format !== 'worldweaver.branch-input' || raw.version !== '1.0') throw new Error('지원하지 않는 분기 입력 형식입니다.');
    const input = clone(raw);
    input.story = story.validate(input.story);
    if (!Array.isArray(input.choices) || input.choices.length < 2 || input.choices.length > 3) throw new Error('비교할 선택은 2~3개입니다.');
    const ids = new Set();
    for (const choice of input.choices) {
      if (!choice || typeof choice.id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(choice.id) || ids.has(choice.id)) throw new Error('선택 ID를 확인하세요.');
      ids.add(choice.id);
      if (typeof choice.action !== 'string' || !choice.action.trim() || choice.action.length > 1600) throw new Error('선택 행동을 1~1600자로 입력하세요.');
      if (choice.privateIntent !== undefined && (typeof choice.privateIntent !== 'string' || choice.privateIntent.length > 1600)) throw new Error('비공개 의도는 1600자 이하여야 합니다.');
    }
    if (input.eventRules !== undefined) {
      if (!Array.isArray(input.eventRules) || input.eventRules.length > 24) throw new Error('승인 사건은 최대 24개입니다.');
      const ruleIds = new Set();
      for (const rule of input.eventRules) {
        if (!rule || !ids.has(rule.choiceId) || ruleIds.has(rule.id)) throw new Error('승인 사건의 선택 연결 또는 ID를 확인하세요.');
        ruleIds.add(rule.id);
      }
      for (const choice of input.choices) story.validateEvents(input.eventRules.filter(r=>r.choiceId === choice.id), input.story.rounds);
    }
    return input;
  }
  // E04-T02: 선택별 순차 큐. 대기→진행→완료/실패/취소를 기록하고, 멈추면 남은 대기 선택은 시작하지 않는다.
  const QUEUE_STATES = ['waiting','running','complete','failed','cancelled'];
  async function run(raw, {signal, generate, review, onProgress = () => {}, onQueue = () => {}} = {}) {
    const input = validate(raw);
    const result = {format:'worldweaver.branch-result', version:'1.0', input, startedAt:new Date().toISOString(), status:'running', branches:[],
      queue:input.choices.map(c => ({choiceId:c.id, status:'waiting'}))};
    const perChoice = input.story.runs * input.story.rounds * (input.story.plot.characters.length + 1);
    onQueue(clone(result.queue));
    for (const choice of input.choices) {
      const item = result.queue.find(q => q.choiceId === choice.id);
      if (signal?.aborted || result.status !== 'running') {
        item.status = 'cancelled'; item.reason = signal?.aborted ? '사용자 중단으로 시작하지 않음' : '앞선 선택이 완료되지 않아 시작하지 않음';
        if (signal?.aborted && result.status === 'running') result.status = 'cancelled';
        continue;
      }
      item.status = 'running'; onQueue(clone(result.queue));
      const batch = await story.runBatch(input.story, {signal, generate, review, initialChoice:choice.action, playerPrivateIntent:choice.privateIntent || '', eventRules:(input.eventRules || []).filter(r=>r.choiceId === choice.id),
        onProgress:p => onProgress({...p, choiceId:choice.id, calls:result.branches.length * perChoice + p.calls, total:input.choices.length * perChoice})});
      result.branches.push({choiceId:choice.id, batch});
      item.status = batch.status; onQueue(clone(result.queue));
      if (batch.status !== 'complete') result.status = batch.status;
    }
    onQueue(clone(result.queue));
    if (result.status === 'running') result.status = 'complete';
    result.completedAt = new Date().toISOString();
    return result;
  }
  function validateResult(raw) {
    if (raw?.format !== 'worldweaver.branch-result' || raw.version !== '1.0') throw new Error('지원하지 않는 결과 형식입니다.');
    const input = validate(raw.input);
    if (!['complete','failed','cancelled'].includes(raw.status) || !Array.isArray(raw.branches) || raw.branches.length > input.choices.length) throw new Error('결과 상태를 확인하세요.');
    const seen = new Set();
    for (const branch of raw.branches) {
      const choice = input.choices.find(c => c.id === branch.choiceId);
      if (!choice || seen.has(choice.id)) throw new Error('선택 참조가 잘못되었습니다.');
      seen.add(choice.id);
      const batch = branch.batch;
      if (batch?.format !== 'worldweaver.story-batch' || batch.version !== '1.0' || JSON.stringify(story.validate(batch.input)) !== JSON.stringify(input.story)) throw new Error('실행 입력이 일치하지 않습니다.');
      if (!Array.isArray(batch.runs) || batch.runs.length > input.story.runs || !['complete','failed','cancelled'].includes(batch.status)) throw new Error('실행 기록이 잘못되었습니다.');
      const runIds = new Set();
      for (const run of batch.runs) {
        if (typeof run.id !== 'string' || runIds.has(run.id) || !Number.isInteger(run.seed)) throw new Error('실행 ID 또는 시드가 잘못되었습니다.');
        runIds.add(run.id);
        if (!Array.isArray(run.turns) || run.turns.length > input.story.rounds * (input.story.plot.characters.length + 1) || !['complete','failed','cancelled'].includes(run.status)) throw new Error('턴 기록이 잘못되었습니다.');
        const ids = new Set();
        for (const turn of run.turns) {
          if (typeof turn.id !== 'string' || ids.has(turn.id) || typeof turn.say !== 'string' || turn.say.length > 1600 || typeof turn.action !== 'string' || turn.action.length > 1600 || typeof turn.name !== 'string' || !Number.isInteger(turn.round) || turn.round < 1 || turn.round > input.story.rounds || !['player', ...input.story.plot.characters.map(c => c.id)].includes(turn.actorId)) throw new Error('턴 참조가 잘못되었습니다.');
          ids.add(turn.id);
        }
        const events = run.events || [];
        if (!Array.isArray(events)) throw new Error('승인 사건 기록을 확인하세요.');
        const eventIds = new Set();
        for (const event of events) {
          const rule = input.eventRules?.find(r=>r.id === event.ruleId && r.choiceId === branch.choiceId);
          const expectedTurnIndex = rule ? rule.afterRound * (input.story.plot.characters.length + 1) - 1 : -1;
          if (!rule || eventIds.has(rule.id) || event.id !== `event_${rule.id}` || event.fact !== rule.fact || event.round !== rule.afterRound || event.kind !== 'author-approved' || JSON.stringify(event.requires) !== JSON.stringify(rule.requires) || event.afterTurnId !== run.turns[expectedTurnIndex]?.id || !rule.requires.every(id=>eventIds.has(id))) throw new Error('승인 사건이 원본 규칙·라운드·선행 사건과 일치하지 않습니다.');
          eventIds.add(rule.id);
        }
        const finishedRounds = Math.floor(run.turns.length / (input.story.plot.characters.length + 1));
        if ((input.eventRules || []).filter(r=>r.choiceId === branch.choiceId && r.afterRound <= finishedRounds).some(r=>!eventIds.has(r.id))) throw new Error('완료된 라운드에 승인 사건이 누락됐습니다.');
        if (events.length && JSON.stringify(run.canonicalFacts) !== JSON.stringify([{id:'world',text:input.story.plot.premise},{id:'opening',text:input.story.plot.opening},...events.map(e=>({id:e.id,text:e.fact}))])) throw new Error('확정 사실이 작성자 승인 사건과 일치하지 않습니다.');
        if (run.turns.length && (run.turns[0].kind !== 'user-choice' || run.turns[0].action !== choice.action)) throw new Error('첫 선택이 일치하지 않습니다.');
      }
    }
    if (raw.status === 'complete' && (raw.branches.length !== input.choices.length || raw.branches.some(b => b.batch.status !== 'complete' || b.batch.runs.length !== input.story.runs || b.batch.runs.some(r => r.status !== 'complete' || r.turns.length !== input.story.rounds * (input.story.plot.characters.length + 1))))) throw new Error('완료 결과 기록이 부족합니다.');
    if (raw.queue !== undefined) {
      // 큐 기록이 있는 결과(0.3.22부터)는 선택마다 한 항목, 끝난 상태만 허용하고 실행 기록과 상태가 맞아야 한다. 이전 결과에는 큐가 없다.
      if (!Array.isArray(raw.queue) || raw.queue.length !== input.choices.length || raw.queue.some((q, i) => q?.choiceId !== input.choices[i].id || !QUEUE_STATES.includes(q.status))) throw new Error('실행 큐 기록이 선택과 일치하지 않습니다.');
      for (const q of raw.queue) {
        const b = raw.branches.find(x => x.choiceId === q.choiceId);
        if (q.status === 'waiting' || q.status === 'running' || (b ? b.batch.status !== q.status : q.status !== 'cancelled')) throw new Error('실행 큐 상태가 실행 기록과 맞지 않습니다.');
      }
    }
    validateContinuations(raw, input);
    validateSummaries(raw);
    return clone(raw);
  }
  // ── E06 관심 가지 이어보기 ─────────────────────────────────────────────
  // 완료된 실행의 끝(체크포인트)에서 새 선택을 넣어 이어서 진행한다.
  // 부모 실행·형제 실행은 바꾸지 않고, 자식은 result.continuations에 따로 쌓는다.
  const MAX_CONTINUATIONS = 12, MAX_DEPTH = 3;
  function findParent(result, ref) {
    if (!ref || typeof ref.runId !== 'string') throw new Error('이어볼 실행을 지정하세요.');
    if (ref.continuationId) {
      const parent = (result.continuations || []).find(c => c.id === ref.continuationId);
      if (!parent) throw new Error('이어볼 가지를 찾지 못했습니다.');
      const run = parent.batch.runs.find(r => r.id === ref.runId);
      if (!run) throw new Error('이어볼 실행을 찾지 못했습니다.');
      return {run, continuation:parent, choiceId:parent.parent.choiceId};
    }
    const branch = result.branches.find(b => b.choiceId === ref.choiceId);
    const run = branch?.batch.runs.find(r => r.id === ref.runId);
    if (!run) throw new Error('이어볼 실행을 찾지 못했습니다.');
    return {run, continuation:null, choiceId:ref.choiceId};
  }
  // 체크포인트: 부모까지의 채택 기록(조상 포함), 확정 사실, 승인 사건, 마지막 턴을 고정한다.
  function checkpoint(result, ref) {
    const {run, continuation, choiceId} = findParent(result, ref);
    if (run.status !== 'complete' || !run.turns.length) throw new Error('완료된 실행에서만 이어볼 수 있습니다. 실패·중단·진행 중인 실행은 끝 상태가 확정되지 않았습니다.');
    const above = continuation ? checkpoint(result, continuation.parent) : {turns:[], events:[], depth:0};
    return {choiceId, runId:run.id, continuationId:continuation?.id || null, depth:above.depth + 1,
      lastTurnId:run.turns.at(-1).id, turnCount:above.turns.length + run.turns.length, seed:run.seed,
      turns:clone([...above.turns, ...run.turns]), events:clone([...above.events, ...(run.events || [])]), canonicalFacts:clone(run.canonicalFacts)};
  }
  function continuationStory(result, point, rounds, runs) {
    return story.validate({...clone(result.input.story), rounds, runs, seed:point.seed});
  }
  async function continueRun(rawResult, {parent, action, privateIntent = '', rounds = 2, runs = 1} = {}, {signal, generate, review, onProgress = () => {}} = {}) {
    const result = validateResult(rawResult);
    result.continuations ||= [];
    if (result.continuations.length >= MAX_CONTINUATIONS) throw new Error(`이어보기는 최대 ${MAX_CONTINUATIONS}개입니다.`);
    if (typeof action !== 'string' || !action.trim() || action.length > 1600) throw new Error('다음 선택 행동을 1~1600자로 입력하세요.');
    if (typeof privateIntent !== 'string' || privateIntent.length > 1600) throw new Error('비공개 의도는 1600자 이하여야 합니다.');
    const point = checkpoint(result, parent);
    if (point.depth > MAX_DEPTH) throw new Error(`이어보기는 ${MAX_DEPTH}단계까지 지원합니다.`);
    const storyInput = continuationStory(result, point, rounds, runs);
    let n = result.continuations.length + 1; while (result.continuations.some(c => c.id === `c${n}`)) n++;
    const id = `c${n}`;
    const batch = await story.runBatch(storyInput, {signal, generate, review, initialChoice:action, playerPrivateIntent:privateIntent,
      history:{turns:point.turns, events:point.events, canonicalFacts:point.canonicalFacts}, turnPrefix:`${id}_`, onProgress});
    result.continuations.push({id, parent:{choiceId:point.choiceId, runId:point.runId, continuationId:point.continuationId, lastTurnId:point.lastTurnId, turnCount:point.turnCount},
      choice:{action, privateIntent}, story:storyInput, batch});
    return result;
  }
  function validateContinuations(raw, input) {
    const list = raw.continuations;
    if (list === undefined) return;
    if (!Array.isArray(list) || list.length > MAX_CONTINUATIONS) throw new Error('이어보기 기록을 확인하세요.');
    const view = {input, branches:raw.branches, continuations:[]};
    for (const item of list) {
      if (!item || typeof item.id !== 'string' || !/^c[0-9]{1,3}$/.test(item.id) || view.continuations.some(c => c.id === item.id)) throw new Error('이어보기 ID가 잘못되었습니다.');
      const p = item.parent || {};
      if (p.continuationId !== null && !view.continuations.some(c => c.id === p.continuationId)) throw new Error('이어보기 부모가 앞선 기록에 없습니다.');
      const point = checkpoint(view, p);
      if (point.depth > MAX_DEPTH || p.lastTurnId !== point.lastTurnId || p.turnCount !== point.turnCount || p.choiceId !== point.choiceId) throw new Error('이어보기 부모의 마지막 턴이 일치하지 않습니다.');
      if (typeof item.choice?.action !== 'string' || !item.choice.action.trim() || item.choice.action.length > 1600 || typeof (item.choice.privateIntent ?? '') !== 'string') throw new Error('이어보기 선택을 확인하세요.');
      const storyInput = continuationStory(view, point, item.story?.rounds, item.story?.runs);
      if (JSON.stringify(story.validate(item.story)) !== JSON.stringify(storyInput)) throw new Error('이어보기 입력이 원래 설정과 일치하지 않습니다.');
      const batch = item.batch;
      if (batch?.format !== 'worldweaver.story-batch' || batch.version !== '1.0' || JSON.stringify(story.validate(batch.input)) !== JSON.stringify(storyInput)) throw new Error('이어보기 실행 입력이 일치하지 않습니다.');
      if (!Array.isArray(batch.runs) || batch.runs.length > storyInput.runs || !['complete','failed','cancelled'].includes(batch.status)) throw new Error('이어보기 실행 기록이 잘못되었습니다.');
      const actors = ['player', ...input.story.plot.characters.map(c => c.id)];
      for (const run of batch.runs) {
        if (typeof run.id !== 'string' || !Number.isInteger(run.seed) || !['complete','failed','cancelled'].includes(run.status) || !Array.isArray(run.turns) || run.turns.length > storyInput.rounds * actors.length) throw new Error('이어보기 턴 기록이 잘못되었습니다.');
        const ids = new Set();
        for (const turn of run.turns) {
          if (typeof turn.id !== 'string' || !turn.id.startsWith(`${item.id}_`) || ids.has(turn.id) || typeof turn.say !== 'string' || typeof turn.action !== 'string' || !Number.isInteger(turn.round) || turn.round < 1 || turn.round > storyInput.rounds || !actors.includes(turn.actorId)) throw new Error('이어보기 턴 참조가 잘못되었습니다.');
          ids.add(turn.id);
        }
        if (run.turns.length && (run.turns[0].kind !== 'user-choice' || run.turns[0].action !== item.choice.action)) throw new Error('이어보기 첫 선택이 일치하지 않습니다.');
        if (JSON.stringify(run.canonicalFacts) !== JSON.stringify(point.canonicalFacts)) throw new Error('이어보기 확정 사실이 부모와 일치하지 않습니다.');
      }
      view.continuations.push(item);
    }
  }
  function findRun(result, ref) {
    if (ref.continuationId) return result.continuations?.find(c => c.id === ref.continuationId && c.parent.choiceId === ref.choiceId)?.batch.runs.find(r => r.id === ref.runId);
    return result.branches.find(b => b.choiceId === ref.choiceId)?.batch.runs.find(r => r.id === ref.runId);
  }
  // E05-T02 장면 요약 검증: 근거 턴은 같은 실행에만 있어야 한다. 요약은 모델이 만든 것이며 확정 상태가 아니다.
  function checkSummary(result, summary) {
    if (!summary || typeof summary.id !== 'string' || !/^sum_[a-zA-Z0-9_-]{1,120}$/.test(summary.id)) throw new Error('요약 ID가 잘못되었습니다.');
    const run = findRun(result, summary.runRef || {});
    if (!run) throw new Error(`요약 ${summary.id}의 실행 참조를 찾지 못했습니다.`);
    if (summary.origin !== 'model-summary' || summary.confirmed !== false) throw new Error('요약은 모델 요약(확정 아님)으로만 저장합니다.');
    for (const [value, name, max] of [[summary.title, '요약 제목', 80], [summary.text, '요약 내용', 600], [summary.model, '요약 모델', 100]]) if (typeof value !== 'string' || !value.trim() || value.length > max) throw new Error(`${name}을 확인하세요.`);
    if (!Array.isArray(summary.evidenceTurnIds) || !summary.evidenceTurnIds.length || summary.evidenceTurnIds.length > 12) throw new Error('요약 근거 턴이 필요합니다.');
    const own = new Set(run.turns.map(t => t.id));
    const foreign = summary.evidenceTurnIds.filter(id => !own.has(id));
    if (foreign.length) throw new Error(`요약 근거가 다른 실행의 턴을 가리킵니다: ${foreign.join(', ')}`);
    return summary;
  }
  function validateSummaries(result) {
    if (result.summaries === undefined) return;
    if (!Array.isArray(result.summaries) || result.summaries.length > 60) throw new Error('요약 기록을 확인하세요.');
    const ids = new Set();
    for (const s of result.summaries) { checkSummary(result, s); if (ids.has(s.id)) throw new Error('요약 ID가 중복됐습니다.'); ids.add(s.id); }
  }
  return {validate, run, validateResult, checkpoint, continueRun, findRun, checkSummary};
})();
if (typeof module !== 'undefined') module.exports = WWBranch;
