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

  // 실제 경로(ollama, generate 주입 없음 = bounded 대화): 부모의 user-choice(say '')와 겹쳐도 자식 첫 선택이 교체되지 않는다.
  const story=require('../extension/story-engine.js');
  const original=global.fetch,asked=[];
  global.fetch=async(url,options)=>{const messages=JSON.parse(options.body).messages;
    const last=[...messages].reverse().find(m=>/(\[\{.*\}\])/s.test(m.content)).content;const list=JSON.parse(/(\[\{.*\}\])/s.exec(last)[1]);
    asked.push(list);return {ok:true,json:async()=>({message:{content:JSON.stringify(list[0])}})};};
  try{
    const letter='숨겨 둔 편지를 꺼내 사서에게 보여준다.';
    const real=await engine.continueRun(base,{parent:{choiceId:'a',runId:parentRun.id},action:letter,rounds:2});
    const realRun=real.continuations[0].batch.runs[0];
    assert.equal(realRun.status,'complete',realRun.error);
    assert.equal(realRun.turns[0].kind,'user-choice');
    assert.equal(realRun.turns[0].action,letter,'첫 선택이 다양성 보정으로 바뀌지 않음');
    assert.ok(!realRun.turns[0].dialogue,'첫 선택에는 대화 보정 표시가 없음');
    const reply=realRun.turns[1];
    assert.match(reply.say,/편지/,'상대가 이번 선택의 대상(편지)에 반응');
    const next=realRun.turns.find(t=>t.round===2 && t.actorId==='player');
    // 0.3.24: 2라운드부터는 서로의 문장을 인용만 되풀이하지 않고, 이미 나온 말을 다시 하지 않는다.
    assert.ok(!realRun.turns.slice(0,realRun.turns.indexOf(next)).some(t=>t.say===next.say),'플레이어가 이미 나온 말을 반복하지 않음');
    assert.ok(!/라고 하셨죠/.test(next.say),'2라운드에서 직전 말 인용 반복 없음');
    assert.equal(realRun.events.length,0);
  }finally{global.fetch=original;}

  // 선택이 다르면 선택지도 다르고, 직전 말이 선택지에 반영된다.
  const input=story.validate(fixture().story),librarian=input.plot.characters[0];
  const say=(choice)=>[{id:'r1_t1',round:1,actorId:'player',name:'플레이어',say:'',action:choice,kind:'user-choice'}];
  const optsLetter=story.dialogueOptions(input,librarian,say('숨겨 둔 편지를 꺼내 보여준다.'),'숨겨 둔 편지를 꺼내 보여준다.',1).options.map(o=>o.say);
  const optsWait=story.dialogueOptions(input,librarian,say('여기서 기다린다.'),'여기서 기다린다.',1).options.map(o=>o.say);
  assert.notDeepEqual(optsLetter,optsWait);
  assert.match(optsLetter[0],/편지/);
  const withLine=[...say('숨겨 둔 편지를 꺼내 보여준다.'),{id:'r1_t2',round:1,actorId:'librarian',name:'사서',say:'이 편지는 누가 썼나요?',action:'질문한다.',kind:'generated-roleplay'}];
  const playerOpts=story.dialogueOptions(input,{id:'assistant',name:'조수'},withLine,'숨겨 둔 편지를 꺼내 보여준다.',1).options;
  assert.ok(playerOpts[0].say.includes('이 편지는 누가 썼나요?'),'첫 라운드에서 직전 질문을 인용해 답함');
  // 시드가 다르면 후보 순서가 달라지고, 같은 시드는 같은 순서다.
  const order=seed=>story.dialogueOptions(input,librarian,say('여기서 기다린다.'),'여기서 기다린다.',2,seed).options.map(o=>o.say).join('|');
  assert.equal(order(5),order(5));assert.notEqual(order(5),order(6));
  assert.equal(story.choiceObject('사정은 말하지 않고 빵 한 봉지를 고르며 안부만 묻는다.'),'빵 한 봉지','수량 단위가 아닌 대상');
  assert.ok(!/[0-9]/.test(JSON.stringify(playerOpts)),'선택지에 새 숫자·사실 없음');

  // Mock 공급자로도 구조 왕복 가능
  const mockInput=fixture();mockInput.story.provider={kind:'mock',model:''};
  const mockBase=await engine.run(mockInput);
  const mockNext=await engine.continueRun(mockBase,{parent:{choiceId:'b',runId:'run_1'},action:'다시 묻는다.',rounds:1});
  assert.equal(mockNext.continuations[0].batch.status,'complete');
  engine.validateResult(mockNext);
  console.log('continuation ok');
})().catch(error=>{console.error(error);process.exitCode=1;});
