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
const blobs=[],context={WWStory:require('../extension/story-engine.js'),WWBranch:require('../extension/branch-engine.js'),WWMap:require('../extension/map-engine.js'),AbortController,Blob,setTimeout:fn=>fn(),
 URL:{createObjectURL:b=>{blobs.push(b);return 'blob:test';},revokeObjectURL(){}},
 document:{getElementById:id=>elements.get(id),createElement:()=>new Element(),querySelectorAll:()=>[...elements.values()]}};
vm.createContext(context);vm.runInContext(fs.readFileSync(require.resolve('../extension/branch.js'),'utf8'),context);
const load=raw=>elements.get('file').handlers.change({target:{files:[{size:1000,text:async()=>JSON.stringify(raw)}],value:'fixture'}});
(async()=>{
  await load(require('../examples/story-input-mock.json'));
  elements.get('choice-a').value='고백한다';elements.get('choice-b').value='숨긴다';
  await elements.get('start').click();
  assert.ok(elements.get('status').textContent.includes('complete'));
  assert.equal(elements.get('map').children.length,2);
  // first branch / first run / first action node opens its own original record
  // 턴 목록은 접기(details) 안에 있다: details > [summary, ul > li > button]
  const list=elements.get('map').children[0].children.find(c=>c.open===true).children[1];
  list.children[0].children[0].click();assert.ok(elements.get('detail').children.length>2);
  elements.get('save-result').click();const result=JSON.parse(await blobs.at(-1).text());
  assert.equal(result.input.choices[0].action,'고백한다');
  await load(result);assert.equal(elements.get('map').children.length,2);
  await load({format:'invalid'});assert.ok(elements.get('status').textContent.includes('실패'));
  assert.equal(elements.get('map').children.length,2);assert.equal(elements.get('choice-a').value,'고백한다');
  const eventInput={format:'worldweaver.branch-input',version:'1.0',story:structuredClone(require('../examples/story-input-mock.json')),choices:[{id:'honest',action:'고백한다.'},{id:'wait',action:'기다린다.'}],eventRules:[{id:'approved',choiceId:'honest',afterRound:1,requires:[],fact:'사서는 방문자의 고백을 들었다.'}]};
  await load(eventInput);assert.equal(elements.get('event-rules').children.length,1);
  elements.get('save-input').click();const exported=JSON.parse(await blobs.at(-1).text());
  assert.deepEqual(exported.eventRules,eventInput.eventRules);assert.equal(exported.choices[0].id,'honest');
  await elements.get('start').click();elements.get('save-result').click();
  const withEvents=JSON.parse(await blobs.at(-1).text());assert.equal(withEvents.branches[0].batch.runs[0].events.length,1);
  await load(withEvents);assert.equal(elements.get('event-rules').children.length,1);
  console.log('PASS: 입력→선택 실행→지도→원문 이동→저장/재열기·잘못된 파일 시 기존 결과 보존 (DOM 대역)');
})().catch(error=>{console.error(error);process.exitCode=1;});
