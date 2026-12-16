'use strict';
// E06-T03: 지도에서 완료 실행 끝 → 다음 선택 입력 → 자식 가지 표시 → 저장/재열기 후 부모 연결 유지 (DOM 대역)
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
class Element {
  constructor(tag){this.tag=tag;this.value='';this.children=[];this.disabled=false;this.handlers={};this.attrs={};this.className='';}
  append(...children){this.children.push(...children);}
  replaceChildren(){this.children=[];}
  remove(){}
  addEventListener(name,fn){this.handlers[name]=fn;}
  setAttribute(name,value){this.attrs[name]=value;}
  querySelector(){return null;}
  focus(){} scrollIntoView(){}
  click(){return this.handlers.click?.();}
}
const walk=(root,out=[])=>{out.push(root);for(const child of root.children||[])walk(child,out);return out;};
const html=fs.readFileSync(require.resolve('../extension/branch.html'),'utf8');
const elements=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new Element()]));
const blobs=[],context={WWStory:require('../extension/story-engine.js'),WWBranch:require('../extension/branch-engine.js'),WWMap:require('../extension/map-engine.js'),AbortController,Blob,setTimeout:fn=>fn(),
 URL:{createObjectURL:b=>{blobs.push(b);return 'blob:test';},revokeObjectURL(){}},
 document:{getElementById:id=>elements.get(id),createElement:tag=>new Element(tag),querySelectorAll:()=>[...elements.values()]}};
vm.createContext(context);vm.runInContext(fs.readFileSync(require.resolve('../extension/branch.js'),'utf8'),context);
const load=raw=>elements.get('file').handlers.change({target:{files:[{size:1000,text:async()=>JSON.stringify(raw)}],value:'fixture'}});
const continueButtons=()=>walk(elements.get('map')).filter(e=>e.className==='continue');
(async()=>{
  await load(require('../examples/story-input-mock.json'));
  elements.get('choice-a').value='고백한다';elements.get('choice-b').value='숨긴다';
  await elements.get('start').click();
  const buttons=continueButtons();
  assert.equal(buttons.length,4,'완료된 실행마다 이어보기 버튼');
  buttons[0].click();
  const form=walk(elements.get('map')).find(e=>e.className==='continue-form');
  const [action,rounds]=form.children.filter(e=>e.tag==='textarea'||e.tag==='input');
  const go=form.children.find(e=>e.textContent==='이어서 실행');
  action.value='편지를 보여준다';rounds.value='1';
  await go.click();
  assert.match(elements.get('status').textContent,/이어보기 c1 · complete/);
  const child=walk(elements.get('map')).find(e=>e.className==='branch continuation');
  assert.ok(child,'자식 가지가 지도에 표시됨');
  assert.match(child.children[0].textContent,/이어보기 c1: 편지를 보여준다/);
  // 자식 노드 → 원문에 부모 위치 표시
  const node=walk(child).find(e=>e.tag==='button'&&e.handlers.click&&/편지를 보여준다/.test(e.textContent||''));
  node.click();
  assert.ok(walk(elements.get('detail')).some(e=>/부모: 선택 A · run_1의 마지막 턴/.test(e.textContent||'')));
  assert.equal(elements.get('start').disabled,false,'실행 후 컨트롤 복원');
  elements.get('save-result').click();
  const saved=JSON.parse(await blobs.at(-1).text());
  assert.equal(saved.continuations[0].parent.runId,'run_1');
  await load(saved);
  assert.ok(walk(elements.get('map')).some(e=>e.className==='branch continuation'),'재열기 후 자식 가지 유지');
  console.log('PASS: 이어보기 버튼→다음 선택→자식 가지 표시→부모 위치 원문→저장/재열기 (DOM 대역)');
})().catch(error=>{console.error(error);process.exitCode=1;});
