"use strict";
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const draft=require('../extension/creator-draft.js');
class Element{constructor(){this.value='';this.children=[];this.disabled=false;this.handlers={};}append(...items){this.children.push(...items);}replaceChildren(){this.children=[];}addEventListener(name,fn){this.handlers[name]=fn;}remove(){}click(){return this.handlers.click?.();}}
const html=fs.readFileSync(require.resolve('../extension/creator.html'),'utf8'),code=fs.readFileSync(require.resolve('../extension/creator.js'),'utf8');let saved=null;
const sorted=value=>Array.isArray(value)?value.map(sorted):value && typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,sorted(value[key])])):value;
function panel({failSet=false,failGet=false,mismatch=false}={}){
 let response;const elements=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new Element()]));
 const ctx={WWCreatorDraft:draft,WWStory:require('../extension/story-engine.js'),WWVNWorld:require('../extension/vn-world-capture.js').WWVNWorld,captureVNWorldPage:()=>{},structuredClone,AbortController,Blob,URL,setTimeout,
 document:{getElementById:id=>elements.get(id),createElement:()=>new Element(),querySelectorAll:()=>[...elements.values()]},
 chrome:{runtime:{id:'test-extension'},storage:{local:{set:async record=>{await Promise.resolve();if(failSet)throw new Error('write denied');saved=sorted(structuredClone(record[draft.KEY]));if(mismatch)saved.fields.premise='wrong';},get:async()=>{await Promise.resolve();if(failGet)throw new Error('read denied');return saved?{[draft.KEY]:structuredClone(saved)}:{};}}},tabs:{query:async()=>[{id:1}]},permissions:{contains:async()=>true},scripting:{executeScript:async()=>response}}};
 vm.createContext(ctx);vm.runInContext(code,ctx);return {elements,ready:ctx.WWCreatorReady,respond:r=>response=r};
}
(async()=>{
 let first=panel();assert.equal(first.elements.get('title').disabled,true);await first.ready;assert.equal(first.elements.get('title').disabled,false);
 const example=require('../examples/story-input-mock.json');await first.elements.get('input-file').handlers.change({target:{files:[{size:1000,text:async()=>JSON.stringify(example)}],value:'fixture'}});
 const raw={supported:true,scope:'vn-world-only',origin:'https://labs.zeta-ai.io',path:'/ko/vn/plots/test/edit',plotId:'test',capturedAt:new Date().toISOString(),status:'collected',value:'닫아도 남아야 하는 세계관'};
 first.respond([{frameId:12,result:raw}]);await first.elements.get('capture-vn').click();first.elements.get('apply-vn').click();await first.elements.get('save-draft').click();assert.ok(first.elements.get('draft-status').textContent.includes('저장 확인됨'));
 let second=panel();await second.ready;assert.equal(second.elements.get('premise').value,raw.value);
 second.respond([{frameId:12,result:{...raw,scope:'vn-title-only',value:'유지할 제목'}}]);await second.elements.get('capture-vn-title').click();second.elements.get('apply-vn-title').click();await second.elements.get('save-draft').click();
 const third=panel();await third.ready;assert.equal(third.elements.get('premise').value,raw.value);assert.equal(third.elements.get('title').value,'유지할 제목');assert.ok(third.elements.get('draft-status').textContent.includes('복원됨'));
 const before=structuredClone(saved),failure=panel({failSet:true});await failure.ready;failure.elements.get('title').value='화면 변경';await failure.elements.get('save-draft').click();assert.deepEqual(saved,before);assert.ok(failure.elements.get('draft-status').textContent.includes('저장 실패'));
 const readFailure=panel({failGet:true});await readFailure.ready;assert.ok(readFailure.elements.get('draft-status').textContent.includes('복원 실패'));
 const wrong=panel({mismatch:true});await wrong.ready;await wrong.elements.get('save-draft').click();assert.ok(wrong.elements.get('draft-status').textContent.includes('일치하지'));
 assert.ok(draft.equivalent({b:1,a:{z:3,x:2}},{a:{x:2,z:3},b:1}));
 console.log('PASS: 비동기 Chrome 저장·읽기대조·복원 전 잠금·키순서 무관·세계관/제목 재열기·쓰기/읽기/불일치 오류 표시');
})().catch(error=>{console.error(error);process.exitCode=1;});
