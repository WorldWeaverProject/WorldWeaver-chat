"use strict";
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
class Element{constructor(){this.value='';this.children=[];this.disabled=false;this.handlers={};}append(...items){this.children.push(...items);}replaceChildren(){this.children=[];}addEventListener(name,fn){this.handlers[name]=fn;}remove(){}click(){return this.handlers.click?.();}}
const html=fs.readFileSync(require.resolve('../extension/creator.html'),'utf8');const elements=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new Element()]));let response;
const blobs=[];const ctx={URL:{createObjectURL:b=>{blobs.push(b);return 'blob:test';},revokeObjectURL(){}},structuredClone,Blob,AbortController,setTimeout:fn=>fn(),WWStory:require('../extension/story-engine.js'),WWVNWorld:require('../extension/vn-world-capture.js').WWVNWorld,captureVNWorldPage:()=>{},chrome:{tabs:{query:async()=>[{id:1}]},permissions:{contains:async()=>true},scripting:{executeScript:async()=>response}},document:{getElementById:id=>elements.get(id),createElement:()=>new Element(),querySelectorAll:()=>[...elements.values()]}};
vm.createContext(ctx);vm.runInContext(fs.readFileSync(require.resolve('../extension/creator.js'),'utf8'),ctx);
(async()=>{
 const original=structuredClone(require('../examples/story-input-mock.json'));original.source={plotId:'old-plot',scope:'visible-prompt-fields'};
 await elements.get('input-file').handlers.change({target:{files:[{size:1000,text:async()=>JSON.stringify(original)}],value:'fixture'}});
 const raw={supported:true,origin:'https://labs.zeta-ai.io',path:'/ko/vn/plots/test/edit',plotId:'test',capturedAt:new Date().toISOString(),scope:'vn-world-only',status:'collected',value:'새 세계관'};
 response=[{frameId:12,result:raw}];
 await elements.get('capture-vn').click();assert.equal(elements.get('premise').value,original.plot.premise);assert.equal(elements.get('vn-review').hidden,false);
 elements.get('apply-vn').click();assert.equal(elements.get('premise').value,'새 세계관');assert.equal(elements.get('title').value,original.plot.title);assert.equal(elements.get('opening').value,original.plot.opening);assert.equal(elements.get('player-goal').value,original.player.goal);
 elements.get('export-input').click();let saved=JSON.parse(await blobs.at(-1).text());assert.deepEqual(saved.plot.characters,original.plot.characters);assert.equal(saved.source.fieldSources.premise.plotId,'test');assert.equal(saved.source.baseSource.plotId,'old-plot');
 for(const [status,value]of [['empty',''],['not-collected',null]]){response=[{frameId:12,result:{...raw,status,value}}];await elements.get('capture-vn').click();elements.get('apply-vn').click();assert.equal(elements.get('premise').value,'새 세계관');assert.equal(elements.get('apply-vn').disabled,true);}
 const titleRaw={...raw,scope:'vn-title-only',value:'새 제목'};response=[{frameId:12,result:titleRaw}];
 await elements.get('capture-vn-title').click();assert.equal(elements.get('title').value,original.plot.title);elements.get('apply-vn-title').click();assert.equal(elements.get('title').value,'새 제목');assert.equal(elements.get('premise').value,'새 세계관');
 elements.get('export-input').click();saved=JSON.parse(await blobs.at(-1).text());assert.equal(saved.source.fieldSources.title.plotId,'test');assert.equal(saved.source.fieldSources.premise.plotId,'test');assert.equal(saved.source.baseSource.plotId,'old-plot');
 response=[{frameId:12,result:{...titleRaw,status:'empty',value:''}}];await elements.get('capture-vn-title').click();elements.get('apply-vn-title').click();assert.equal(elements.get('title').value,'새 제목');
 response=[{frameId:12,result:{...titleRaw,path:'/ko/vn/plots/other/edit',plotId:'other',value:'다른 플롯'}}];await elements.get('capture-vn-title').click();elements.get('apply-vn-title').click();assert.equal(elements.get('title').value,'새 제목');assert.ok(elements.get('vn-title-status').textContent.includes('다른 플롯'));
 // 새 입력 파일을 열면 이전 플롯의 미적용 원문도 폐기한다.
 await elements.get('input-file').handlers.change({target:{files:[{size:1000,text:async()=>JSON.stringify(original)}],value:'fixture'}});elements.get('apply-vn-title').click();assert.equal(elements.get('title').value,original.plot.title);
 console.log('PASS: VN 읽기→검토 전 미반영→세계관만 적용·다른 필드/출처 보존·빈/미수집 시 미변경');
})().catch(error=>{console.error(error);process.exitCode=1;});
