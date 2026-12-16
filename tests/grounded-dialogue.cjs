"use strict";
const assert=require('node:assert/strict'),engine=require('../extension/story-engine.js');
const fixture=()=>{const x=structuredClone(require('../examples/story-input-mock.json'));x.provider={kind:'ollama',model:'fixture'};x.runs=1;x.rounds=3;return x;};
(async()=>{
 const original=global.fetch;let first,forceRepeat=false,malicious=false;const prior=new Map();
 try{
 global.fetch=async(url,options)=>{const messages=JSON.parse(options.body).messages,last=[...messages].reverse().find(m=>/(\[\{.*\}\])/s.test(m.content)).content;const list=JSON.parse(/(\[\{.*\}\])/s.exec(last)[1]);let answer=list[0];if(malicious){malicious=false;answer={say:'비밀 통로에서 범인을 찾았어요.',action:'범인을 체포했다.'};}else if(forceRepeat && prior.has(messages[0].content)){answer=prior.get(messages[0].content);}else {first=answer;prior.set(messages[0].content,answer);}return {ok:true,json:async()=>({message:{content:JSON.stringify(answer)}})};};
 const x=fixture();const explore=await engine.runBatch(x,{initialChoice:'함께 찾아볼게요.'});const wait=await engine.runBatch(x,{initialChoice:'여기서 기다릴게요.'});
 for(const b of [explore,wait]){assert.equal(b.status,'complete');assert.equal(b.runs[0].turns.length,6);assert.equal(b.runs[0].canonicalFacts.length,2);for(const t of b.runs[0].turns.slice(1)){assert.equal(t.physicalOutcomeVerified,false);assert.equal(t.grounding.method,'grounded-dialogue-options');}}
 assert.equal(explore.runs[0].turns[1].dialogue.mode,'explore');assert.equal(wait.runs[0].turns[1].dialogue.mode,'wait');assert.notEqual(explore.runs[0].turns[1].say,wait.runs[0].turns[1].say);
 assert.deepEqual(explore.runs[0].turns.filter(t=>t.actorId==='librarian').map(t=>t.dialogue.phase),['clarify','conditions','proposal']);
 first=null;prior.clear();forceRepeat=true;const repaired=await engine.runBatch(x,{initialChoice:'함께 찾아볼게요.'});assert.equal(repaired.status,'complete',JSON.stringify(repaired.runs.map(r=>r.error)));assert.ok(repaired.runs[0].turns.some(t=>t.dialogue?.responseOrigin==='bounded-diversity-repair'));for(const id of ['player','librarian']){const actions=repaired.runs[0].turns.filter(t=>t.actorId===id).map(t=>t.action);assert.equal(actions.length,new Set(actions).size);}
 forceRepeat=false;malicious=true;const safe=await engine.runBatch(x,{initialChoice:'함께 찾아볼게요.'});assert.equal(safe.status,'complete');assert.ok(safe.runs[0].rejectedDrafts.length);assert.ok(!JSON.stringify(safe.runs[0].turns).includes('범인을'));assert.equal(safe.runs[0].events.length,0);
 const long=fixture();long.rounds=8;const longRun=await engine.runBatch(long,{initialChoice:'함께 찾아볼게요.'});assert.equal(longRun.status,'complete');assert.equal(longRun.runs[0].turns.length,16);
 const outside=[{id:'world',kind:'setting',text:'도서관에서 책을 찾는다.'}];assert.equal(engine.strictGrounding({say:'비밀 통로에서 범인을 찾았다.',action:'선택의 이유를 질문한다.'},outside).supported,false);
 console.log('PASS: 선택 방향별 다른 질문/제안·3단계 대화·같은 인물 행동 반복 완화/교체 표시·새 사실 초안 거부·확정 사건/물리 성공 미생성');
 }finally{global.fetch=original;}
})().catch(e=>{console.error(e);process.exitCode=1;});
