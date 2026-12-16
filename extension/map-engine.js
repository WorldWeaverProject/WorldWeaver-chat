/* E05 분기 지도 변환·장면 요약. 지도 노드 ID는 저장된 선택·실행·턴·사건·이어보기 ID에서 만든다.
   대안 관계(선택끼리, 반복끼리)와 연속 관계(한 실행 안의 턴 순서, 이어보기)를 다른 간선으로 구분한다.
   실패·취소된 실행은 '미완결'로만 표시하고 결말로 표시하지 않는다. 완료 실행의 끝도 '지정 라운드 종료'이며 결말 판정이 아니다. */
'use strict';
const WWMap = (() => {
  const story = typeof module !== 'undefined' ? require('./story-engine.js') : WWStory;
  const branch = typeof module !== 'undefined' ? require('./branch-engine.js') : WWBranch;
  const clone = value => structuredClone(value);
  const END = Object.freeze({complete:'지정 라운드 종료 · 결말 판정 아님', failed:'실패 · 미완결', cancelled:'취소 · 미완결'});
  const runKey = ref => [ref.choiceId, ref.continuationId || '', ref.runId].join('/');
  function build(raw) {
    const result = branch.validateResult(raw);
    const nodes = [], edges = [], add = node => { nodes.push(node); return node.id; };
    const root = add({id:'root', kind:'start', label:result.input.story.plot.opening});
    const addRun = (run, ref, parentId, edgeKind, label) => {
      const runId = add({id:`run:${runKey(ref)}`, kind:'run', ref:clone(ref), label, status:run.status, seed:run.seed, incomplete:run.status !== 'complete'});
      edges.push({from:parentId, to:runId, kind:edgeKind});
      let prev = runId;
      for (const turn of run.turns) {
        const id = add({id:`turn:${runKey(ref)}/${turn.id}`, kind:'turn', ref:{...clone(ref), turnId:turn.id}, round:turn.round, actorId:turn.actorId, label:`${turn.name}: ${turn.action}`, userChoice:turn.kind === 'user-choice'});
        edges.push({from:prev, to:id, kind:'sequence'}); prev = id;
        for (const event of run.events || []) if (event.afterTurnId === turn.id) {
          const eventId = add({id:`event:${runKey(ref)}/${event.id}`, kind:'event', ref:{...clone(ref), turnId:turn.id}, label:event.fact, origin:'author-approved'});
          edges.push({from:prev, to:eventId, kind:'sequence'}); prev = eventId;
        }
      }
      const endId = add({id:`end:${runKey(ref)}`, kind:run.status === 'complete' ? 'run-end' : 'incomplete', ref:clone(ref), status:run.status, label:END[run.status], error:run.error || null});
      edges.push({from:prev, to:endId, kind:'sequence'});
      return {lastTurnNode:run.turns.length ? `turn:${runKey(ref)}/${run.turns.at(-1).id}` : runId};
    };
    for (const choice of result.input.choices) {
      const choiceId = add({id:`choice:${choice.id}`, kind:'choice', ref:{choiceId:choice.id}, label:choice.action, status:null});
      edges.push({from:root, to:choiceId, kind:'alternative'});
      const b = result.branches.find(x => x.choiceId === choice.id);
      const q = result.queue?.find(x => x.choiceId === choice.id);
      nodes.find(n => n.id === choiceId).status = b ? b.batch.status : 'not-run';
      if (!b) { const id = add({id:`not-run:${choice.id}`, kind:'not-run', ref:{choiceId:choice.id}, label:q?.reason || '실행하지 않음'}); edges.push({from:choiceId, to:id, kind:'sequence'}); continue; }
      for (const run of b.batch.runs) addRun(run, {choiceId:choice.id, continuationId:null, runId:run.id}, choiceId, 'alternative', `반복 ${run.id}`);
    }
    for (const c of result.continuations || []) {
      const parentNode = `turn:${runKey({choiceId:c.parent.choiceId, continuationId:c.parent.continuationId, runId:c.parent.runId})}/${c.parent.lastTurnId}`;
      if (!nodes.some(n => n.id === parentNode)) throw new Error(`이어보기 ${c.id}의 부모 턴을 지도에서 찾지 못했습니다.`);
      for (const run of c.batch.runs) addRun(run, {choiceId:c.parent.choiceId, continuationId:c.id, runId:run.id}, parentNode, 'continuation', `이어보기 ${c.id}: ${c.choice.action}`);
    }
    const ids = new Set(nodes.map(n => n.id));
    if (ids.size !== nodes.length || edges.some(e => !ids.has(e.from) || !ids.has(e.to))) throw new Error('지도 노드 ID가 중복되거나 간선이 끊어졌습니다.');
    return {nodes, edges};
  }
  // 지도 필터: 선택·상태(완료/미완결)·이어보기 포함 여부. 숨긴 실행의 턴·사건·끝 노드도 함께 숨긴다.
  function filter(map, {choiceId = 'all', status = 'all', continuations = true} = {}) {
    const runStatus = ref => map.nodes.find(n => n.kind === 'run' && n.ref.choiceId === ref.choiceId && (n.ref.continuationId || null) === (ref.continuationId || null) && n.ref.runId === ref.runId)?.status;
    const keep = node => {
      if (!node.ref) return true;
      if (choiceId !== 'all' && node.ref.choiceId !== choiceId) return false;
      if (!continuations && node.ref.continuationId) return false;
      if (status === 'all' || node.kind === 'choice') return true;
      if (node.kind === 'not-run') return status === 'incomplete';
      return status === 'complete' ? runStatus(node.ref) === 'complete' : runStatus(node.ref) !== 'complete';
    };
    const nodes = map.nodes.filter(keep), ids = new Set(nodes.map(n => n.id));
    return {nodes, edges:map.edges.filter(e => ids.has(e.from) && ids.has(e.to))};
  }
  // 실행 하나의 장면 요약을 모델에 요청한다. 실패하면 result를 바꾸지 않고 이유만 돌려준다(원문 탐색은 그대로).
  async function summarize(raw, ref, {model, signal, generate} = {}) {
    const result = branch.validateResult(raw);
    const run = branch.findRun(result, ref);
    if (!run) throw new Error('요약할 실행을 찾지 못했습니다.');
    if (!run.turns.length) return {result, error:'요약할 턴이 없습니다.'};
    const useModel = model || result.input.story.provider.model;
    if (!generate && result.input.story.provider.kind !== 'ollama') return {result, error:'Mock 공급자는 요약을 만들지 않습니다. Ollama 모델을 지정하세요.'};
    const messages = [
      {role:'system', content:'너는 이야기 기록을 요약하는 도구다. 주어진 턴 기록에 실제로 있는 말과 행동만 요약한다. 새 사실·결과·감정의 확정은 만들지 않는다. 행동은 "시도했다"로 쓰고 성공을 판정하지 않는다. 출력은 JSON {"title":"20자 이내","text":"2~3문장","evidenceTurnIds":["요약 근거가 된 턴 id"]} 하나만. evidenceTurnIds에는 아래 turns의 id만 쓴다.'},
      {role:'user', content:JSON.stringify({world:result.input.story.plot.premise, turns:run.turns.map(t => ({id:t.id, round:t.round, who:t.name, say:t.say, action:t.action})), events:(run.events || []).map(e => ({afterTurnId:e.afterTurnId, fact:e.fact}))})}
    ];
    const schema = {type:'object', properties:{title:{type:'string'}, text:{type:'string'}, evidenceTurnIds:{type:'array', items:{type:'string'}}}, required:['title','text','evidenceTurnIds'], additionalProperties:false};
    let answer;
    try { answer = generate ? await generate(messages, {model:useModel, schema, signal}) : await story.requestJSON(messages, {model:useModel, seed:run.seed, signal, schema, maxTokens:400, temperature:0}); }
    catch (error) { if (signal?.aborted) throw error; return {result, error:`요약 실패: ${error.message}`}; }
    const summary = {id:`sum_${[ref.choiceId, ref.continuationId || 'base', ref.runId].join('_')}`, runRef:{choiceId:ref.choiceId, continuationId:ref.continuationId || null, runId:ref.runId},
      title:String(answer?.title ?? '').trim().slice(0, 80), text:String(answer?.text ?? '').trim().slice(0, 600), evidenceTurnIds:Array.isArray(answer?.evidenceTurnIds) ? [...new Set(answer.evidenceTurnIds.map(String))].slice(0, 12) : [],
      origin:'model-summary', confirmed:false, model:useModel, createdAt:new Date().toISOString()};
    try { branch.checkSummary(result, summary); } catch (error) { return {result, error:`요약을 채택하지 않았습니다: ${error.message}`, rejected:summary}; }
    result.summaries = [...(result.summaries || []).filter(s => s.id !== summary.id), summary];
    return {result:branch.validateResult(result), summary};
  }
  return {END, build, filter, summarize, runKey};
})();
if (typeof module !== 'undefined') module.exports = WWMap;
