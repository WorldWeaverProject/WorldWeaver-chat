const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
class Element {
  constructor(){this.value='';this.children=[];this.disabled=false;this.handlers={};this.attrs={};}
  append(...children){this.children.push(...children);}
  replaceChildren(){this.children=[];}
  addEventListener(name,fn){this.handlers[name]=fn;}
  setAttribute(name,value){this.attrs[name]=value;}
  querySelector(){return null;}
  focus(){} scrollIntoView(){}
  click(){return this.handlers.click?.();}
}
const html=fs.readFileSync(require.resolve('../extension/branch.html'),'utf8');
const elements=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new Element()]));
const blobs=[],context={WWStory:require('../extension/story-engine.js'),WWBranch:require('../extension/branch-engine.js'),WWMap:require('../extension/map-engine.js'),AbortController,Blob,setTimeout,clearTimeout,
 URL:{createObjectURL:b=>{blobs.push(b);return 'blob:test';},revokeObjectURL(){}},
 document:{getElementById:id=>elements.get(id),createElement:()=>new Element(),querySelectorAll:()=>[...elements.values()]}};
let response,saved;context.structuredClone=structuredClone;context.WWVNChoices=require('../extension/vn-choices-capture.js').WWVNChoices;context.captureVNChoicesPage=()=>{};context.chrome={tabs:{query:async()=>[{id:1}]},permissions:{contains:async()=>true},scripting:{executeScript:async()=>response},storage:{local:{set:async data=>{saved=structuredClone(data);},get:async()=>structuredClone(saved || {})}}};
vm.createContext(context);vm.runInContext(fs.readFileSync(require.resolve('../extension/branch.js'),'utf8'),context);
const load=raw=>elements.get('file').handlers.change({target:{files:[{size:1000,text:async()=>JSON.stringify(raw)}],value:'fixture'}});
vm.runInContext(fs.readFileSync(require.resolve('../extension/vn-choices-ui.js'),'utf8'),context);

(async()=>{
 const story=structuredClone(require('../examples/story-input-mock.json'));
 story.source={scope:'partial-vn-fields',fieldSources:{premise:{plotId:'test'}}};
 await load(story);elements.get('choice-a').value='기존 선택';elements.get('private-a').value='기존 의도';
 const raw={supported:true,scope:'vn-visible-choices',origin:'https://labs.zeta-ai.io',path:'/ko/vn/plots/test/edit',plotId:'test',capturedAt:new Date().toISOString(),total:2,choices:[{index:1,action:'함께 찾아볼게요.'},{index:2,action:'여기서 기다릴게요.'}]};
 response=[{frameId:12,result:raw}];await elements.get('capture-vn-choices').click();
 assert.equal(elements.get('choice-a').value,'기존 선택');assert.equal(elements.get('vn-choices-review').hidden,false);assert.ok(elements.get('vn-choices-status').textContent.includes('아직 A·B에는 적용하지 않았습니다'));
 elements.get('add-event').click();assert.equal(elements.get('event-rules').children.length,1);
 await elements.get('apply-vn-choices').click();assert.equal(elements.get('choice-a').value,raw.choices[0].action);assert.equal(elements.get('private-a').value,'');assert.equal(elements.get('event-rules').children.length,0);
 elements.get('save-input').click();const exported=JSON.parse(await blobs.at(-1).text());assert.deepEqual(exported.story.plot,story.plot);assert.equal(exported.story.source.fieldSources.choices.plotId,'test');assert.equal(exported.choices.length,2);assert.ok(elements.get('vn-choices-status').textContent.includes('저장 확인됨'));
 await load(story);await elements.get('restore-vn-choices').click();assert.equal(elements.get('choice-a').value,raw.choices[0].action);
 response=[{frameId:12,result:{...raw,total:4,choices:[1,2,3,4].map(index=>({index,action:'선택 '+index}))}}];await elements.get('capture-vn-choices').click();await elements.get('apply-vn-choices').click();assert.equal(elements.get('choice-a').value,raw.choices[0].action);
 const labels=elements.get('vn-choices-list').children;labels[1].children[0].checked=true;labels[3].children[0].checked=true;await elements.get('apply-vn-choices').click();assert.equal(elements.get('choice-a').value,'선택 2');assert.equal(elements.get('choice-b').value,'선택 4');assert.equal(elements.get('choice-c').value,'');
 response=[{frameId:12,result:raw}];await elements.get('capture-vn-choices').click();await load(story);await elements.get('apply-vn-choices').click();assert.equal(elements.get('choice-a').value,'');
 response=[{frameId:12,result:{...raw,plotId:'other',path:'/ko/vn/plots/other/edit'}}];await elements.get('capture-vn-choices').click();assert.ok(elements.get('vn-choices-status').textContent.includes('다른 플롯'));
 response=[{frameId:12,result:raw}];await elements.get('capture-vn-choices').click();context.chrome.storage.local.set=async()=>{throw new Error('저장 오류');};await elements.get('apply-vn-choices').click();assert.ok(elements.get('vn-choices-status').textContent.includes('저장 오류'));assert.equal(elements.get('choice-a').value,raw.choices[0].action);
 context.chrome.scripting.executeScript=async()=>{throw new Error('프레임 접근 거부');};await elements.get('capture-vn-choices').click();assert.ok(elements.get('vn-choices-status').textContent.includes('프레임 접근 거부'));assert.equal(elements.get('vn-choices-review').hidden,true);
 context.setTimeout=fn=>{queueMicrotask(fn);return 1;};context.clearTimeout=()=>{};context.chrome.scripting.executeScript=()=>new Promise(()=>{});await elements.get('capture-vn-choices').click();assert.ok(elements.get('vn-choices-status').textContent.includes('10초'));
 console.log('PASS: 선택지 미리보기·명시 적용·기존 설정 보존·의도/사건 초기화·4개 중 명시 선택·출처·저장/복원·다른 플롯/오래된 검토/저장 실패 처리 (DOM 대역)');
})().catch(e=>{console.error(e);process.exitCode=1;});
