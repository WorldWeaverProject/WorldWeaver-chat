"use strict";
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const engine=require('../extension/story-engine.js'),capture=require('../extension/vn-world-capture.js');
class Element{constructor(){this.value='';this.children=[];this.disabled=false;this.handlers={};}append(...items){this.children.push(...items);}replaceChildren(){this.children=[];}addEventListener(name,fn){this.handlers[name]=fn;}remove(){}click(){return this.handlers.click?.();}}
const html=fs.readFileSync(require.resolve('../extension/creator.html'),'utf8'),code=fs.readFileSync(require.resolve('../extension/creator.js'),'utf8');
const store=new Map();
function panel(failWrites=false){let response;const elements=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new Element()]));const blobs=[];
 const ctx={structuredClone,WWCreatorDraft:require('../extension/creator-draft.js'),WWStory:engine,WWVNWorld:capture.WWVNWorld,captureVNWorldPage:capture.captureVNWorldPage,AbortController,Blob,setTimeout:fn=>fn(),localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>{if(failWrites)throw new Error('quota');store.set(k,v);}},URL:{createObjectURL:b=>{blobs.push(b);return 'blob:test';},revokeObjectURL(){}},chrome:{tabs:{query:async()=>[{id:1}]},permissions:{contains:async()=>true},scripting:{executeScript:async()=>response}},document:{getElementById:id=>elements.get(id),createElement:()=>new Element(),querySelectorAll:()=>[...elements.values()]}};
 vm.createContext(ctx);vm.runInContext(code,ctx);return {elements,blobs,respond:value=>response=value};}
(async()=>{
 const example=structuredClone(require('../examples/story-input-mock.json'));
 let first=panel();await first.elements.get('input-file').handlers.change({target:{files:[{size:1000,text:async()=>JSON.stringify(example)}],value:'fixture'}});
 const source={supported:true,origin:'https://labs.zeta-ai.io',path:'/ko/vn/plots/test/edit',plotId:'test',capturedAt:new Date().toISOString(),scope:'vn-world-only',status:'collected',value:'유지되어야 하는 세계관'};
 first.respond([{frameId:12,result:source}]);await first.elements.get('capture-vn').click();first.elements.get('apply-vn').click();
 let reopened=panel();assert.equal(reopened.elements.get('premise').value,'유지되어야 하는 세계관','panel reload must preserve world');
 reopened.respond([{frameId:12,result:{...source,scope:'vn-title-only',value:'새 제목'}}]);await reopened.elements.get('capture-vn-title').click();reopened.elements.get('apply-vn-title').click();
 let third=panel();assert.equal(third.elements.get('title').value,'새 제목');assert.equal(third.elements.get('premise').value,'유지되어야 하는 세계관');third.elements.get('export-input').click();const exported=JSON.parse(await third.blobs.at(-1).text());assert.deepEqual(exported.plot.characters,example.plot.characters);assert.equal(exported.source.fieldSources.premise.plotId,'test');assert.equal(exported.source.fieldSources.title.plotId,'test');
 third.elements.get('premise').value='직접 고친 세계관';third.elements.get('premise').handlers.input({target:third.elements.get('premise')});assert.equal(panel().elements.get('premise').value,'직접 고친 세계관');
 // 제목 읽기만 하고 미적용한 원문은 복원하지 않는다.
 third.respond([{frameId:12,result:{...source,scope:'vn-title-only',value:'미적용 제목'}}]);await third.elements.get('capture-vn-title').click();const fourth=panel();assert.equal(fourth.elements.get('title').value,'새 제목');assert.equal(fourth.elements.get('apply-vn-title').disabled,true);
 const validStorage=store.get(require('../extension/creator-draft.js').KEY);
 const quota=panel(true);quota.elements.get('premise').value='저장 실패해도 화면에는 유지';quota.elements.get('premise').handlers.input();assert.equal(quota.elements.get('premise').value,'저장 실패해도 화면에는 유지');assert.ok(quota.elements.get('draft-status').textContent.includes('저장 실패'));assert.equal(store.get(require('../extension/creator-draft.js').KEY),validStorage);
 store.set(require('../extension/creator-draft.js').KEY,'{"format":"broken"}');const broken=panel();assert.ok(broken.elements.get('draft-status').textContent.includes('복원 실패'));assert.equal(store.get(require('../extension/creator-draft.js').KEY),'{"format":"broken"}');
 console.log('PASS: 세계관 적용→패널 재열기→제목 적용→재열기·세계관/인물/출처 보존·수동 편집 저장·미적용 원문 미복원');
})().catch(error=>{console.error(error);process.exitCode=1;});
