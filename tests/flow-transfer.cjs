"use strict";
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
class Element{
 constructor(){this.value='';this.children=[];this.disabled=false;this.handlers={};}
 append(...items){this.children.push(...items);}replaceChildren(){this.children=[];}addEventListener(n,f){this.handlers[n]=f;}click(){return this.handlers.click?.();}remove(){}focus(){}scrollIntoView(){}setAttribute(){}querySelector(){return null;}
}
const stored={};let response,denyWrite=false;
function screen(name,search=''){
 const html=fs.readFileSync(require.resolve('../extension/'+name+'.html'),'utf8'),elements=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new Element()])),blobs=[],location={search,href:name+'.html'};
 for(const m of html.matchAll(/<[^>]*id="([^"]+)"[^>]*\bdisabled\b[^>]*>/g))elements.get(m[1]).disabled=true;
 const context={structuredClone,AbortController,Blob,URLSearchParams,crypto:require('node:crypto').webcrypto,setTimeout,clearTimeout,location,window:{addEventListener(){}},URL:{createObjectURL:b=>{blobs.push(b);return 'blob:test';},revokeObjectURL(){}},document:{getElementById:id=>elements.get(id),createElement:()=>new Element(),querySelectorAll:()=>[...elements.values()]},chrome:{runtime:{id:'fixture'},tabs:{query:async()=>[{id:1}]},permissions:{contains:async()=>true},scripting:{executeScript:async()=>response},storage:{local:{get:async key=>({[key]:structuredClone(stored[key])}),set:async data=>{if(denyWrite)throw new Error('저장 실패');Object.assign(stored,structuredClone(data));}}}}};
 vm.createContext(context);for(const m of html.matchAll(/<script src="([^"]+)"/g))vm.runInContext(fs.readFileSync(require.resolve('../extension/'+m[1]),'utf8'),context,{filename:m[1]});return {context,elements,blobs,location};
}
(async()=>{
 const c=screen('creator');await c.context.WWCreatorReady;const story=structuredClone(require('../examples/story-input-mock.json'));story.source={scope:'partial-vn-fields',fieldSources:{premise:{plotId:'test'}}};
 await c.elements.get('input-file').handlers.change({target:{files:[{size:100,text:async()=>JSON.stringify(story)}],value:''}});
 response=[{frameId:1,result:{supported:true,scope:'vn-intro-narrator-turns',origin:'https://labs.zeta-ai.io',path:'/ko/vn/plots/test/edit',plotId:'test',capturedAt:new Date().toISOString(),status:'collected',total:3,turns:[{index:1,speaker:'내레이터',kind:'dialogue',text:'첫 문장'},{index:2,speaker:'내레이터',kind:'dialogue',text:''},{index:3,speaker:'내레이터',kind:'dialogue',text:'다음 문장'}]}}];
 await c.elements.get('capture-vn-intro').click();c.elements.get('apply-vn-intro').click();await c.elements.get('save-draft').click();const opening=c.elements.get('opening').value;
 await c.elements.get('send-to-branch').click();assert.ok(c.location.href.startsWith('branch.html?handoff='));assert.equal(c.blobs.length,0);
 const b=screen('branch',c.location.href.slice(c.location.href.indexOf('?')));await b.context.WWBranchTransferReady;assert.ok(b.elements.get('context').textContent.includes(opening));assert.equal(b.elements.get('start').disabled,false);
 response=[{frameId:1,result:{supported:true,scope:'vn-visible-choices',origin:'https://labs.zeta-ai.io',path:'/ko/vn/plots/test/edit',plotId:'test',capturedAt:new Date().toISOString(),total:2,choices:[{index:1,action:'찾는다.'},{index:2,action:'기다린다.'}]}}];
 await b.elements.get('capture-vn-choices').click();await b.elements.get('apply-vn-choices').click();await b.elements.get('start').click();assert.ok(b.elements.get('status').textContent.includes('complete'));
 b.elements.get('save-result').click();const result=JSON.parse(await b.blobs.at(-1).text());assert.equal(result.input.story.plot.opening,opening);assert.deepEqual(result.input.story.source.fieldSources.opening.omittedEmptyIndices,[2]);
 const reopened=screen('branch');await reopened.context.WWBranchTransferReady;await reopened.elements.get('restore-vn-choices').click();assert.equal(reopened.elements.get('choice-a').value,'찾는다.');assert.ok(reopened.elements.get('context').textContent.includes(opening));
 const stale=screen('branch','?handoff=wrong');await stale.context.WWBranchTransferReady;assert.ok(stale.elements.get('transfer-status').textContent.includes('입력 전달 실패'));assert.equal(stale.elements.get('start').disabled,true);
 c.location.href='creator.html';c.elements.get('opening').value='';await c.elements.get('send-to-branch').click();assert.equal(c.location.href,'creator.html');assert.ok(c.elements.get('transfer-status').textContent.includes('시작 상황'));
 c.elements.get('opening').value=opening;denyWrite=true;await c.elements.get('send-to-branch').click();assert.equal(c.location.href,'creator.html');assert.ok(c.elements.get('transfer-status').textContent.includes('저장 실패'));
 console.log('PASS: 전체 HTML 초기화→인트로 여러/빈 턴→적용/저장→파일 없이 비교 전달→선택지 적용→Mock 실행→결과 저장→새 화면 복원·오래된 전달/필수 누락/저장 실패 차단');
})().catch(e=>{console.error(e);process.exitCode=1;});
