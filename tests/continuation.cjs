'use strict';
// E06 관심 가지 이어보기: 체크포인트·부모 문맥 실행·부모/형제 불변·저장 왕복·변조 거부
const assert=require('node:assert/strict');
const engine=require('../extension/branch-engine.js');
const fixture=()=>{const story=structuredClone(require('../examples/story-input-mock.json'));story.provider={kind:'ollama',model:'test'};
  return {format:'worldweaver.branch-input',version:'1.0',story,choices:[{id:'a',action:'비밀을 고백한다.'},{id:'b',action:'비밀을 숨긴다.'}]};};
const generate=tag=>async messages=>{const context=JSON.parse(messages[1].content);return {say:`${tag} 대사 ${context.history.length}`,action:`${tag} 행동 ${context.history.length}`};};
(async()=>{
  const base=await engine.run(fixture(),{generate:generate('부모')});
  assert.equal(base.status,'complete');
  const before=JSON.stringify({branches:base.branches,input:base.input});
  const parentRun=base.branches[0].batch.runs[0];

  // T01: 체크포인트는 부모 기록·마지막 턴·시드를 고정한다.
  const point=engine.checkpoint(base,{choiceId:'a',runId:parentRun.id});
  assert.equal(point.lastTurnId,parentRun.turns.at(-1).id);
  assert.equal(point.turnCount,parentRun.turns.length);
  assert.equal(point.seed,parentRun.seed);
  assert.equal(point.depth,1);

  // T02: 자식은 부모 기록 뒤에서 시작하고 부모·형제를 바꾸지 않는다.
  const histories=[];
  const one=await engine.continueRun(base,{parent:{choiceId:'a',runId:parentRun.id},action:'열쇠를 건넨다.',rounds:2},
    {generate:async messages=>{const context=JSON.parse(messages[1].content);histories.push(context.history);return generate('자식')(messages);}});
  assert.equal(JSON.stringify({branches:one.branches,input:one.input}),before,'부모·형제 실행 불변');
  assert.equal(base.continuations,undefined,'입력 결과 객체도 변경하지 않음');
  const child=one.continuations[0];
  assert.equal(child.id,'c1');
  assert.deepEqual(child.parent,{choiceId:'a',runId:parentRun.id,continuationId:null,lastTurnId:parentRun.turns.at(-1).id,turnCount:parentRun.turns.length});
  const childRun=child.batch.runs[0];
  assert.equal(childRun.status,'complete');
  assert.equal(childRun.turns[0].kind,'user-choice');
  assert.equal(childRun.turns[0].action,'열쇠를 건넨다.');
  assert.ok(childRun.turns.every(t=>t.id.startsWith('c1_')),'자식 턴 ID는 부모와 구분');
  assert.equal(childRun.turns.length,2*(base.input.story.plot.characters.length+1));
  assert.equal(childRun.seed,parentRun.seed);
  // 첫 AI 응답의 문맥: 부모 전체 기록 + 자식 첫 선택. 빈 기록에서 다시 시작하지 않는다.
  assert.equal(histories[0].length,parentRun.turns.length+1);
  assert.deepEqual(histories[0].slice(0,parentRun.turns.length).map(t=>t.action),parentRun.turns.map(t=>t.action));
  assert.ok(!histories.flat().some(t=>t.action.startsWith('비밀을 숨긴다')),'다른 선택의 기록이 섞이지 않음');

  // 두 단계 이어보기: 조부모 기록까지 문맥에 포함
  const deep=[];
  const two=await engine.continueRun(one,{parent:{continuationId:'c1',runId:childRun.id},action:'문을 잠근다.',rounds:1},
    {generate:async messages=>{deep.push(JSON.parse(messages[1].content).history);return generate('손자')(messages);}});
  assert.equal(two.continuations[1].parent.continuationId,'c1');
  assert.equal(two.continuations[1].parent.turnCount,parentRun.turns.length+childRun.turns.length);
  assert.equal(deep[0].length,parentRun.turns.length+childRun.turns.length+1);

  // 저장·재열기 왕복 후 부모 연결 유지
  const reopened=engine.validateResult(JSON.parse(JSON.stringify(two)));
  assert.deepEqual(reopened.continuations.map(c=>c.parent.continuationId),[null,'c1']);

  // 변조 거부
  const tamper=fn=>{const copy=structuredClone(two);fn(copy);assert.throws(()=>engine.validateResult(copy));};
  tamper(r=>{r.continuations[0].parent.lastTurnId='r1_t1';});
  tamper(r=>{r.continuations[0].batch.runs[0].turns[0].action='다른 선택';});
  tamper(r=>{r.continuations[1].parent.continuationId='c9';});
  tamper(r=>{r.continuations.reverse();});
  tamper(r=>{r.continuations[0].story.plot.premise='바뀐 세계관';r.continuations[0].batch.input.plot.premise='바뀐 세계관';});

  // 실패·중단한 실행에서는 이어볼 수 없다.
  const abort=new AbortController();
  const cancelled=await engine.run(fixture(),{signal:abort.signal,generate:async()=>{abort.abort();return {say:'',action:'중단'};}});
  assert.throws(()=>engine.checkpoint(cancelled,{choiceId:'a',runId:'run_1'}),/완료된 실행에서만/);
  await assert.rejects(engine.continueRun(base,{parent:{choiceId:'a',runId:'run_9'},action:'x'}),/찾지 못했습니다/);
  await assert.rejects(engine.continueRun(base,{parent:{choiceId:'a',runId:parentRun.id},action:'  '}),/다음 선택/);

  // Mock 공급자로도 구조 왕복 가능
  const mockInput=fixture();mockInput.story.provider={kind:'mock',model:''};
  const mockBase=await engine.run(mockInput);
  const mockNext=await engine.continueRun(mockBase,{parent:{choiceId:'b',runId:'run_1'},action:'다시 묻는다.',rounds:1});
  assert.equal(mockNext.continuations[0].batch.status,'complete');
  engine.validateResult(mockNext);
  console.log('continuation ok');
})().catch(error=>{console.error(error);process.exitCode=1;});
