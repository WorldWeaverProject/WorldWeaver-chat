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
  async function run(raw, {signal, generate, review, onProgress = () => {}} = {}) {
    const input = validate(raw);
    const result = {format:'worldweaver.branch-result', version:'1.0', input, startedAt:new Date().toISOString(), status:'running', branches:[]};
    const perChoice = input.story.runs * input.story.rounds * (input.story.plot.characters.length + 1);
    for (const choice of input.choices) {
      if (signal?.aborted) { result.status = 'cancelled'; break; }
      const batch = await story.runBatch(input.story, {signal, generate, review, initialChoice:choice.action, playerPrivateIntent:choice.privateIntent || '', eventRules:(input.eventRules || []).filter(r=>r.choiceId === choice.id),
        onProgress:p => onProgress({...p, choiceId:choice.id, calls:result.branches.length * perChoice + p.calls, total:input.choices.length * perChoice})});
      result.branches.push({choiceId:choice.id, batch});
      if (batch.status !== 'complete') {result.status = batch.status; break;}
    }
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
    return clone(raw);
  }
  return {validate, run, validateResult};
})();
if (typeof module !== 'undefined') module.exports = WWBranch;
