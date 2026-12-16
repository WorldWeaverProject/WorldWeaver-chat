'use strict';
// E05-T01·T02: 실행 기록→지도(저장 ID 기반, 대안/연속/이어보기 구분, 실패를 결말로 표시하지 않음)·장면 요약 근거 검사
const assert=require('node:assert/strict'),B=require('../extension/branch-engine.js'),M=require('../extension/map-engine.js');
(async()=>{
  const input=structuredClone(require('../examples/branch-approved-events.json'));input.story.runs=2;
  const result=await B.run(input);
  const withChild=await B.continueRun(result,{parent:{choiceId:'honest',runId:'run_1'},action:'편지를 보여준다.',rounds:1});
  const map=M.build(withChild);
  const ids=new Set(map.nodes.map(n=>n.id));assert.equal(ids.size,map.nodes.length);
  // 노드 ID는 저장된 ID에서 만든다.
  for(const b of withChild.branches)for(const run of b.batch.runs){assert.ok(ids.has(`run:${b.choiceId}//${run.id}`));for(const t of run.turns)assert.ok(ids.has(`turn:${b.choiceId}//${run.id}/${t.id}`));}
  assert.ok(ids.has('event:honest//run_1/event_heard') && ids.has('event:wait//run_2/event_waiting'));
  const child=withChild.continuations[0];assert.ok(ids.has(`turn:honest/c1/run_1/${child.batch.runs[0].turns[0].id}`));
  // 간선 종류: 선택끼리·반복끼리는 대안, 실행 안은 연속, 이어보기는 부모 마지막 턴에서 시작
  const kinds=e=>map.edges.filter(x=>x.kind===e);
  assert.equal(kinds('alternative').filter(e=>e.from==='root').length,2);
  assert.equal(kinds('alternative').filter(e=>e.from==='choice:honest').length,2,'반복 2회는 대안');
  const parentLast=`turn:honest//run_1/${result.branches[0].batch.runs[0].turns.at(-1).id}`;
  assert.deepEqual(kinds('continuation').map(e=>e.from),[parentLast]);
  // 이벤트는 해당 턴 바로 뒤의 연속 사건
  const eventEdge=map.edges.find(e=>e.to==='event:honest//run_1/event_heard');assert.equal(eventEdge.kind,'sequence');assert.equal(eventEdge.from,'turn:honest//run_1/r1_t2');
  // 완료 실행의 끝도 결말이 아니다. 실패·취소는 미완결로만 표시한다.
  assert.ok(map.nodes.filter(n=>n.kind==='run-end').every(n=>/결말 판정 아님/.test(n.label)));
  assert.ok(!map.nodes.some(n=>n.kind==='ending'));
  const abort=new AbortController(),ollama=structuredClone(input);ollama.story.provider={kind:'ollama',model:'test'};
  let n=0;const failed=await B.run(ollama,{generate:async()=>{if(++n>1)throw new Error('offline');return {say:'네',action:'고개를 끄덕인다.'};}});
  const fmap=M.build(failed);
  const end=fmap.nodes.find(x=>x.id==='end:honest//run_1');assert.equal(end.kind,'incomplete');assert.match(end.label,/실패 · 미완결/);assert.match(end.error,/offline/);
  assert.equal(fmap.nodes.find(x=>x.id==='not-run:wait').kind,'not-run');assert.match(fmap.nodes.find(x=>x.id==='not-run:wait').label,/시작하지 않음/);
  assert.equal(fmap.nodes.find(x=>x.id==='run:honest//run_1').incomplete,true);
  const cancelled=await B.run(ollama,{signal:abort.signal,generate:async()=>{abort.abort();return {say:'',action:'중단'};}});
  assert.match(M.build(cancelled).nodes.find(x=>x.id==='end:honest//run_1').label,/취소 · 미완결/);
  // 필터
  const only=M.filter(map,{choiceId:'wait'});assert.ok(only.nodes.every(x=>!x.ref || x.ref.choiceId==='wait'));
  assert.equal(M.filter(map,{continuations:false}).nodes.filter(x=>x.ref?.continuationId).length,0);
  const inc=M.filter(fmap,{status:'incomplete'});assert.ok(inc.nodes.some(x=>x.id==='not-run:wait')&&inc.nodes.some(x=>x.id==='end:honest//run_1'));
  assert.equal(M.filter(fmap,{status:'complete'}).nodes.filter(x=>x.kind==='turn').length,0);

  // T02 요약: 근거 턴은 같은 실행에만. 모델 요약·확정 아님으로 저장
  const fixed=await B.run(ollama,{generate:async()=>({say:'네',action:'고개를 끄덕인다.'})});
  const ref={choiceId:'honest',continuationId:null,runId:'run_1'};
  const own=fixed.branches[0].batch.runs[0].turns.map(t=>t.id);
  const ok=await M.summarize(fixed,ref,{generate:async(messages,opts)=>{assert.ok(opts.schema);assert.ok(JSON.parse(messages[1].content).turns.every(t=>own.includes(t.id)));return {title:'고백',text:'방문자가 고백을 시도했다.',evidenceTurnIds:own.slice(0,2)};}});
  assert.ok(ok.summary);assert.equal(ok.summary.origin,'model-summary');assert.equal(ok.summary.confirmed,false);assert.equal(ok.summary.model,'test');
  assert.equal(ok.result.summaries.length,1);B.validateResult(JSON.parse(JSON.stringify(ok.result)));
  assert.equal(fixed.summaries,undefined,'원본 결과 불변');
  // 다른 실행의 턴을 근거로 대면 채택하지 않고 결과를 바꾸지 않는다.
  const other=fixed.branches[1].batch.runs[0].turns[1].id;
  const foreign=await M.summarize(fixed,ref,{generate:async()=>({title:'x',text:'y',evidenceTurnIds:['r1_t1','zz_9']})});
  assert.equal(foreign.summary,undefined);assert.match(foreign.error,/다른 실행의 턴/);assert.equal(foreign.result.summaries,undefined);
  const crossRun=await M.summarize(fixed,{...ref,runId:'run_2'},{generate:async()=>({title:'x',text:'y',evidenceTurnIds:['r1_t2']})});
  assert.match(crossRun.error,/다른 실행의 턴.*r1_t2/,`run_2 요약이 run_1 턴(${other})을 근거로 쓰면 거부`);
  // 모델 실패: 원문 탐색 유지
  const down=await M.summarize(fixed,ref,{generate:async()=>{throw new Error('Ollama 서버에 연결하지 못했습니다');}});
  assert.match(down.error,/요약 실패/);assert.equal(down.result.summaries,undefined);assert.equal(M.build(down.result).nodes.filter(x=>x.kind==='turn').length,M.build(fixed).nodes.filter(x=>x.kind==='turn').length);
  // Mock은 요약을 만들지 않는다.
  assert.match((await M.summarize(result,ref)).error,/Mock/);
  // 저장된 요약 변조 거부
  const tamper=fn=>{const x=structuredClone(ok.result);fn(x.summaries[0]);assert.throws(()=>B.validateResult(x),/요약/);};
  tamper(s=>{s.evidenceTurnIds=[other.replace('r1','r9')];});tamper(s=>{s.confirmed=true;});tamper(s=>{s.runRef.runId='run_9';});tamper(s=>{s.origin='fact';});
  console.log('PASS: 저장 ID 기반 지도·대안/연속/이어보기 간선·사건 순서·실패/취소/미실행을 결말로 표시하지 않음·필터·요약 근거 같은 실행만·실패 시 원문 유지·확정 아님 표시·요약 변조 거부');
})().catch(e=>{console.error(e);process.exitCode=1;});
