"use strict";
const assert=require('node:assert/strict'),engine=require('../extension/story-engine.js');
(async()=>{
 await assert.rejects(engine.ollama([],{model:'fixture',seed:7,fetchFn:async()=>({ok:false,status:403})}),/403.*OLLAMA_ORIGINS/);
 await assert.rejects(engine.ollama([],{model:'fixture',seed:7,fetchFn:async()=>({ok:false,status:500})}),/Ollama 요청 실패 \(500\)/);
 console.log('PASS: Ollama 403 출처 허용 안내 및 일반 HTTP 오류 구분');
})().catch(e=>{console.error(e);process.exitCode=1;});
