'use strict';
// E04-T01·T02·T04: 스냅샷 불변·첫 선택 주입·반복 독립·순차 큐 상태·취소 전달·부분 결과 보관·중복 실행 방지
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const engine=require('../extension/branch-engine.js');
const fixture=()=>{const story=structuredClone(require('../examples/story-input-mock.json'));story.provider={kind:'ollama',model:'test'};
  return {format:'worldweaver.branch-input',version:'1.0',story,choices:[{id:'a',action:'비밀을 고백한다.'},{id:'b',action:'비밀을 숨긴다.'},{id:'c',action:'자리를 뜬다.'}]};};
const keepAlive=setInterval(()=>{},1000);
(async()=>{
  // T01: 입력 스냅샷은 실행 전후로 바뀌지 않는다. 각 선택은 같은 시작에서 출발하고, 첫 선택이 모든 인물의 문맥 첫 기록이다.
  const input=fixture(),before=JSON.stringify(input),contexts=[];
  const result=await engine.run(input,{generate:async messages=>{const c=JSON.parse(messages[1].content);contexts.push({system:messages[0].content,...c});
    return {say:`대사 ${contexts.length}`,action:`행동 ${contexts.length}`};}});
  assert.equal(JSON.stringify(input),before,'원본 입력 불변');
  assert.equal(result.status,'complete');
  for(const ctx of contexts){
    assert.equal(ctx.opening,input.story.plot.opening,'모든 선택이 같은 시작 상황');
    assert.ok(input.choices.some(c=>c.action===ctx.history[0].action),'첫 기록은 지정한 선택');
  }
  for(const [i,choice] of input.choices.entries()) {
    const runs=result.branches[i].batch.runs;
    assert.ok(runs.every(r=>r.turns[0].kind==='user-choice' && r.turns[0].action===choice.action && r.turns[0].say===''));
    // 인물(사서)의 첫 응답 문맥에 이 선택만 들어 있고 다른 선택은 없다.
    const npc=contexts.filter(c=>c.history[0].action===choice.action && c.nextSpeaker==='사서');
    assert.ok(npc.length && npc.every(c=>!input.choices.filter(x=>x.id!==choice.id).some(x=>JSON.stringify(c.history).includes(x.action))));
  }
  // 반복 실행 사이에도 기록이 새지 않는다: 각 문맥의 기록 수는 그 실행 안의 턴 수를 넘지 않는다.
  const perRun=input.story.rounds*(input.story.plot.characters.length+1);
  assert.ok(contexts.every(c=>c.history.length<perRun));
  assert.ok(contexts.filter(c=>c.history.length===1).length===input.choices.length*input.story.runs,'실행마다 빈 기록 + 첫 선택에서 시작');
  // 독립 ID·시드·조건
  for(const b of result.branches){assert.deepEqual(b.batch.runs.map(r=>r.id),['run_1','run_2']);assert.deepEqual(b.batch.runs.map(r=>r.seed),[7,8]);assert.deepEqual(b.batch.input,result.input.story);}
  // 결과의 한 가지를 고쳐도 형제 가지는 영향을 받지 않는다(사본 분리).
  const copy=structuredClone(result);copy.branches[0].batch.runs[0].turns[1].say='변경';assert.notEqual(copy.branches[1].batch.runs[0].turns[1].say,'변경');
  assert.notEqual(result.branches[0].batch.runs[0].turns,result.branches[1].batch.runs[0].turns);

  // T02: 큐 상태 대기→진행→완료
  const states=[];
  const queued=await engine.run(fixture(),{generate:async()=>({say:'네',action:'고개를 끄덕인다.'}),onQueue:q=>states.push(q.map(x=>x.status[0]).join(''))});
  assert.deepEqual(states,['www','rww','cww','crw','ccw','ccr','ccc','ccc']);
  assert.deepEqual(queued.queue.map(q=>q.status),['complete','complete','complete']);
  engine.validateResult(queued);
  // 실패: 실패한 선택 뒤의 대기 선택은 시작하지 않고 이유를 남긴다.
  let n=0;const failed=await engine.run(fixture(),{generate:async()=>{if(++n>3)throw new Error('offline');return {say:'네',action:`행동 ${n}`};}});
  assert.deepEqual(failed.queue.map(q=>q.status),['failed','cancelled','cancelled']);
  assert.match(failed.queue[1].reason,/앞선 선택/);assert.equal(failed.branches.length,1);
  const failedRun=failed.branches[0].batch.runs[0];assert.equal(failedRun.status,'failed');assert.equal(failedRun.turns.length,4,'실패 전까지 채택한 턴 보존');
  engine.validateResult(failed);
  // 큐 변조 거부
  const tamper=fn=>{const x=structuredClone(queued);fn(x);assert.throws(()=>engine.validateResult(x),/큐/);};
  tamper(x=>{x.queue[0].status='running';});tamper(x=>{x.queue[2].status='failed';});tamper(x=>{x.queue.pop();});
  // 이전 결과(큐 없음)도 그대로 열린다.
  const old=structuredClone(queued);delete old.queue;engine.validateResult(old);

  // T04: 화면에서 진행 중 요청까지 취소 전달, 완료 턴 유지, 대기 선택 미시작, 중복 실행 방지 (DOM 대역)
  class Element{constructor(){this.value='';this.children=[];this.disabled=false;this.handlers={};this.attrs={};this.hidden=false;this.checked=false;}
    append(...c){this.children.push(...c);}replaceChildren(...c){this.children=[...c];}addEventListener(n,f){this.handlers[n]=f;}setAttribute(n,v){this.attrs[n]=v;}querySelector(){return null;}focus(){}scrollIntoView(){}click(){return this.handlers.click?.();}}
  const html=fs.readFileSync(require.resolve('../extension/branch.html'),'utf8');
  const elements=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new Element()]));
  let requests=0,aborted=0,release;
  const fetch=(url,{signal,body})=>{requests++;
    if(requests<=2)return Promise.resolve({ok:true,json:async()=>({message:{content:JSON.stringify(JSON.parse(/(\[\{.*\}\])/s.exec(JSON.parse(body).messages.at(-1).content)?.[1]||'[{"say":"네","action":"고개를 끄덕인다."}]')[0])}})});
    return new Promise((_,reject)=>{release=()=>{};signal.addEventListener('abort',()=>{aborted++;reject(signal.reason);});});};
  const context={AbortController,AbortSignal,Blob,setTimeout,clearTimeout,structuredClone,fetch,URL:{createObjectURL:()=>'blob:x',revokeObjectURL(){}},window:{addEventListener(){}},
    document:{getElementById:id=>elements.get(id),createElement:()=>new Element(),querySelectorAll:()=>[...elements.values()]}};
  vm.createContext(context);
  for(const m of html.matchAll(/<script src="([^"]+)"/g))vm.runInContext(fs.readFileSync(require.resolve('../extension/'+m[1]),'utf8'),context,{filename:m[1]});
  const $=id=>elements.get(id);
  const ui=fixture();ui.story.runs=1;
  await $('file').handlers.change({target:{files:[{size:1000,text:async()=>JSON.stringify(ui)}],value:'x'}});
  const running=$('start').click();
  await new Promise(r=>setTimeout(r,20));
  assert.equal($('start').disabled,true);assert.equal($('stop').disabled,false);
  $('start').handlers.click();// 중복 실행 시도는 무시
  assert.equal(requests,3,'두 응답 후 세 번째 요청이 진행 중');
  $('stop').click();await running;
  assert.equal(aborted,1,'진행 중 요청에 취소 신호 전달');
  assert.match($('status').textContent,/cancelled/);
  const map=$('map').children;assert.equal(map.length,3);
  const first=map[0].children.find(c=>c.children?.length&&c.children[0]?.children?.[0]?.handlers?.click);
  assert.equal(first.children.length,3,'취소 전 채택한 3턴(첫 선택+2응답)을 지도에 유지');
  assert.ok(JSON.stringify(map[1].children).includes('미실행'),'대기 선택은 시작하지 않음');
  assert.equal($('save-result').disabled,false,'부분 결과 저장 가능');
  assert.equal($('start').disabled,false);
  console.log('PASS: 입력 불변·첫 선택 주입/문맥 반영·형제/반복 독립·ID/시드 보존·큐 대기/진행/완료/실패/취소·변조 거부·화면 취소 전달/완료 턴 유지/대기 미시작/중복 실행 방지');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>clearInterval(keepAlive));
