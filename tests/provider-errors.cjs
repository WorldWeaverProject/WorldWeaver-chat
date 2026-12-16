'use strict';
// E04-T03: 텍스트 Provider 오류 구분(잘못된 JSON·시간 초과·연결 실패)과 Mock 자동 대체 없음
const assert=require('node:assert/strict'),story=require('../extension/story-engine.js'),branch=require('../extension/branch-engine.js');
const reply=content=>async()=>({ok:true,json:async()=>({message:{content}})});
const keepAlive=setInterval(()=>{},1000); // AbortSignal.timeout 타이머는 프로세스를 붙잡지 않으므로 검사 동안 유지
(async()=>{
  const call=(fetchFn,extra={})=>story.ollama([],{model:'fixture',seed:7,fetchFn,...extra});
  await assert.rejects(call(reply('대사만 있는 문장')),/모델 응답이 JSON 형식이 아닙니다: 대사만/);
  await assert.rejects(call(async()=>({ok:true,json:async()=>{throw new SyntaxError('bad');}})),/응답 본문이 JSON이 아닙니다/);
  await assert.rejects(call(reply('{"say":"안녕"}')),/응답 행동/,'필수 필드 누락');
  await assert.rejects(call(async()=>{throw new TypeError('fetch failed');}),/서버에 연결하지 못했습니다.*fetch failed/);
  const hang=(url,{signal})=>new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason)));
  await assert.rejects(call(hang,{timeoutMs:30}),/응답 시간 초과: 0초|응답 시간 초과/);
  // 사용자가 중단하면 시간 초과·연결 실패로 바꾸지 않고 중단 그대로 전달한다.
  const user=new AbortController();setTimeout(()=>user.abort(),10);
  await assert.rejects(call(hang,{signal:user.signal,timeoutMs:5000}),e=>e.name==='AbortError');
  assert.deepEqual(await call(reply('{"say":"네","action":"고개를 끄덕인다."}')),{say:'네',action:'고개를 끄덕인다.'});

  // 실행 단위: Ollama가 꺼져 있으면 실패로 기록하고 이유를 남긴다. Mock 응답으로 바꾸지 않는다.
  const original=global.fetch;
  try{
    global.fetch=async()=>{throw new TypeError('fetch failed');};
    const input={format:'worldweaver.branch-input',version:'1.0',story:structuredClone(require('../examples/story-input-mock.json')),choices:[{id:'a',action:'묻는다.'},{id:'b',action:'기다린다.'}]};
    input.story.provider={kind:'ollama',model:'qwen3:8b'};input.story.runs=1;
    const result=await branch.run(input);
    assert.equal(result.status,'failed');
    const run=result.branches[0].batch.runs[0];
    assert.equal(run.status,'failed');assert.match(run.error,/서버에 연결하지 못했습니다/);
    assert.equal(run.turns.length,1,'고정 첫 선택만 남고 생성 턴은 없음');
    assert.ok(!JSON.stringify(result).includes('[연결 점검]'),'Mock 응답으로 대체하지 않음');
    assert.equal(result.input.story.provider.kind,'ollama');
    assert.deepEqual(result.queue.map(q=>q.status),['failed','cancelled']);
    branch.validateResult(result);
    global.fetch=async()=>({ok:true,json:async()=>({message:{content:'not json'}})});
    const bad=await branch.run(input);assert.match(bad.branches[0].batch.runs[0].error,/JSON 형식이 아닙니다/);
  }finally{global.fetch=original;}
  console.log('PASS: Provider 오류 구분(잘못된 JSON·본문·필드 누락·연결 실패·시간 초과)·사용자 중단 보존·실패 기록·Mock 자동 대체 없음');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>clearInterval(keepAlive));
