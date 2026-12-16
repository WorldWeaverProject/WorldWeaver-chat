'use strict';
const assert=require('node:assert/strict'),engine=require('../extension/story-engine.js');
const fixture=()=>{const input=structuredClone(require('../examples/story-input-mock.json'));input.provider={kind:'ollama',model:'test'};input.runs=1;input.rounds=1;return input;};
const deny=()=>({supported:false,issues:['설정에 없는 일주일 기록을 단정함'],evidence:[]});
const allow=sources=>({supported:true,issues:[],evidence:[{sourceId:'world',quote:sources[0].text}]});
(async()=>{
 const input=fixture();let generation=0,reviews=0;
 const result=await engine.runBatch(input,{initialChoice:'책을 찾자고 제안한다.',playerPrivateIntent:'SECRET_MARKER',
 generate:async messages=>{generation++;if(generation===1)return {say:'최근 일주일에 세 번 도난당했어요.',action:'기록을 꺼낸다.'};assert.ok(messages.at(-1).content.includes('사실 검증'));return {say:'함께 찾아볼까요?',action:'상대의 답을 기다린다.'};},
 review:async(candidate,sources)=>{reviews++;assert.ok(!JSON.stringify(sources).includes('SECRET_MARKER'));return reviews===1?deny():allow(sources);}});
 assert.equal(result.status,'complete');assert.equal(result.runs[0].rejectedDrafts.length,1);
 assert.ok(!JSON.stringify(result.runs[0].turns).includes('세 번 도난'));
 assert.equal(result.runs[0].canonicalFacts.length,2);
 assert.equal(result.runs[0].turns[1].grounding.supported,true);
 const failed=await engine.runBatch(input,{initialChoice:'질문한다.',generate:async()=>({say:'일주일 기록이다',action:'기록을 본다'}),review:async()=>deny()});
 assert.equal(failed.status,'failed');assert.equal(failed.runs[0].turns.length,1);assert.equal(failed.runs[0].rejectedDrafts.length,2);
 const offline=await engine.runBatch(input,{initialChoice:'질문한다.',generate:async()=>({say:'질문',action:'기다림'}),review:async()=>{throw new Error('검수 서버 오류');}});
 assert.equal(offline.status,'failed');assert.equal(offline.runs[0].turns.length,1);
 const sources=[{id:'world',text:'도서관에서 책을 찾는다.'}];
 const strictSources=[{id:'world',kind:'setting',text:'도서관에서 책을 찾는다.'},{id:'r1_t1',kind:'speech-and-attempt-only',text:'상대가 오른쪽 서가를 보자고 말했다.'}];
 for (const say of ['최근 일주일 동안 세 번 도난당했어요.','출입 기록에서 김민수가 범인인 것을 확인했어요.','출입 기록이 있으니 보세요.','책은 없지만 다른 곳에 있을 거예요.','그 비밀번호는 무엇인가요?']) {
   assert.equal(engine.strictGrounding({say,action:'상대의 답을 기다린다.'},strictSources).supported,false,say);
 }
 assert.equal(engine.strictGrounding({say:'그 말씀은 이해했어요. 함께 확인해 볼까요?',action:'상대의 답을 기다린다.'},strictSources).supported,true);
 assert.equal(engine.strictGrounding({say:'그 말을 믿어요.',action:'명부에서 범인을 찾아냈다.'},strictSources).supported,false);
 assert.throws(()=>engine.checkGrounding({supported:true,issues:[],evidence:[]},sources));
 assert.throws(()=>engine.checkGrounding({supported:true,issues:[],evidence:[{sourceId:'world',quote:'없는 인용'}]},sources));
 assert.throws(()=>engine.checkGrounding({supported:true,issues:[],evidence:[{sourceId:'unknown',quote:'책'}]},sources));
 const cancelled=new AbortController();
 const stopped=await engine.runBatch(input,{signal:cancelled.signal,initialChoice:'질문한다.',generate:async()=>({say:'질문',action:'기다림'}),review:async(candidate,src)=>{cancelled.abort();return allow(src);}});
 assert.equal(stopped.status,'cancelled');assert.equal(stopped.runs[0].turns.length,1);
 console.log('PASS: 설정외 초안 제외·한 번 수정·재거절/검수오류 차단·근거 ID/인용 검사·비밀 분리·취소 시 미채택');
})().catch(error=>{console.error(error);process.exitCode=1;});
