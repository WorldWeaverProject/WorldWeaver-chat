'use strict';
const assert=require('node:assert/strict'),engine=require('../extension/story-engine.js');
(async()=>{
 const input=structuredClone(require('../examples/story-input-mock.json'));
 input.provider={kind:'ollama',model:'test'};input.runs=1;input.rounds=2;
 let count=0;
 const result=await engine.runBatch(input,{generate:async messages=>{
   count++;
   if(count===3){assert.ok(messages.at(-1).content.includes('직전 출력'));return {say:'새 질문',action:'대답을 기다린다'};}
   return count<=2 ? {say:'반복',action:'살핀다'} : {say:'답변',action:`돌아본다 ${count}`};
 }});
 assert.equal(result.status,'complete');assert.equal(count,5);
 assert.equal(result.runs[0].turns[1].qualityRetry,true);
 assert.deepEqual(result.runs[0].turns[1].qualityWarnings,[]);
 const stuck=await engine.runBatch(input,{generate:async()=>({say:'반복',action:'살핀다'})});
 assert.equal(stuck.status,'complete');assert.equal(stuck.runs[0].turns.length,4);
 assert.ok(stuck.runs[0].turns[1].qualityWarnings.length);
 console.log('PASS: 동일 대사/행동 1회 재요청·개선 기록·계속 반복될 때 경고 보존');
})().catch(error=>{console.error(error);process.exitCode=1;});
