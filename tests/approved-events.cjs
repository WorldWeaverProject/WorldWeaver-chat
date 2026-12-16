'use strict';
const assert=require('node:assert/strict'),branch=require('../extension/branch-engine.js'),story=require('../extension/story-engine.js');
const fixture=()=>({format:'worldweaver.branch-input',version:'1.0',story:structuredClone(require('../examples/story-input-mock.json')),choices:[{id:'a',action:'솔직하게 말한다.'},{id:'b',action:'대답을 미룬다.'}],eventRules:[
 {id:'confession',choiceId:'a',afterRound:1,requires:[],fact:'방문자는 사서에게 책을 옮겼다고 말했다.'},
 {id:'cooperate',choiceId:'a',afterRound:2,requires:['confession'],fact:'사서는 방문자와 함께 책을 찾기로 했다.'},
 {id:'doubt',choiceId:'b',afterRound:1,requires:[],fact:'사서는 방문자의 답을 기다리고 있다.'}
]});
(async()=>{
 const input=fixture();input.story.rounds=2;input.story.runs=2;const original=JSON.stringify(input);
 const result=await branch.run(input);branch.validateResult(result);
 assert.equal(JSON.stringify(input),original);
 assert.deepEqual(result.branches[0].batch.runs[0].events.map(e=>e.ruleId),['confession','cooperate']);
 assert.deepEqual(result.branches[1].batch.runs[0].events.map(e=>e.ruleId),['doubt']);
 assert.notStrictEqual(result.branches[0].batch.runs[0].events,result.branches[0].batch.runs[1].events);
 assert.equal(result.branches[0].batch.runs[0].events[0].afterTurnId,'r1_t2');
 assert.ok(!JSON.stringify(result.branches[1].batch.runs[0].canonicalFacts).includes('함께 책을 찾기로'));
 const bad=structuredClone(result);bad.branches[0].batch.runs[0].events[0].fact='다른 결과';assert.throws(()=>branch.validateResult(bad));
 const missing=structuredClone(result);missing.branches[0].batch.runs[0].events=[];assert.throws(()=>branch.validateResult(missing));
 const canonical=structuredClone(result);canonical.branches[0].batch.runs[0].canonicalFacts.push({id:'fake',text:'임의 사건'});assert.throws(()=>branch.validateResult(canonical));
 for(const mutate of [x=>x.eventRules[1].requires=['unknown'],x=>x.eventRules[1].requires=['doubt'],x=>x.eventRules[1].afterRound=1,x=>x.eventRules[0].requires=['cooperate'],x=>x.eventRules[2].id='confession']) {
   const invalid=fixture();mutate(invalid);assert.throws(()=>branch.validate(invalid));
 }
 const ai=fixture();ai.story.provider={kind:'ollama',model:'test'};ai.story.runs=1;ai.story.rounds=2;
 let count=0;
 const generated=await branch.run(ai,{generate:async messages=>{count++;const context=JSON.parse(messages[1].content);if(context.history.length<2)assert.equal(context.confirmedEvents.length,0);else assert.equal(context.confirmedEvents.length,1);return {say:'그 말씀은 이해했어요.',action:`확인 ${count}`};}});
 assert.equal(generated.status,'complete');
 const abort=new AbortController();
 const stopped=await branch.run(ai,{signal:abort.signal,generate:async()=>{abort.abort();return {say:'',action:'멈춤'};}});
 assert.equal(stopped.status,'cancelled');assert.equal(stopped.branches[0].batch.runs[0].events.length,0);
 const sources=story.groundingSources(ai.story,{id:'player'},[],'',result.branches[0].batch.runs[0].events);
 assert.equal(story.strictGrounding({say:input.eventRules[1].fact,action:'고개를 끄덕인다.'},sources).supported,true);
 console.log('PASS: 선택별 승인 사건·라운드/선행조건·분기 독립성·다음 턴 전달·취소 미발화·변조/누락 거부');
})().catch(error=>{console.error(error);process.exitCode=1;});
