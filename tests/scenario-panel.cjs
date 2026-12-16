'use strict';
// E03-T03·T04: 시나리오 추가·수정·삭제, 시나리오별 선택 보관, 결과의 원래 개정본 보존, 한도·예상량, 고른 시나리오만 실행 (DOM 대역, 실제 HTML 스크립트 순서)
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
class Element {
  constructor(){this.value='';this.children=[];this.disabled=false;this.handlers={};this.attrs={};this.hidden=false;this.checked=false;}
  append(...children){this.children.push(...children);}
  replaceChildren(...children){this.children=[...children];}
  addEventListener(name,fn){this.handlers[name]=fn;}
  setAttribute(name,value){this.attrs[name]=value;}
  querySelector(){return null;}
  focus(){} scrollIntoView(){}
  click(){return this.handlers.click?.();}
}
const html=fs.readFileSync(require.resolve('../extension/branch.html'),'utf8');
const elements=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new Element()]));
elements.get('project-editor').hidden=true;
const blobs=[],context={AbortController,Blob,setTimeout,clearTimeout,structuredClone,
 URL:{createObjectURL:b=>{blobs.push(b);return 'blob:test';},revokeObjectURL(){}},window:{addEventListener(){}},
 document:{getElementById:id=>elements.get(id),createElement:()=>new Element(),querySelectorAll:()=>[...elements.values()]}};
vm.createContext(context);
for(const m of html.matchAll(/<script src="([^"]+)"/g))vm.runInContext(fs.readFileSync(require.resolve('../extension/'+m[1]),'utf8'),context,{filename:m[1]});
const $=id=>elements.get(id);
const load=raw=>$('file').handlers.change({target:{files:[{size:1000,text:async()=>JSON.stringify(raw)}],value:'x'}});
const blob=async()=>JSON.parse(await blobs.at(-1).text());
const pick=id=>{$('scenario-select').value=id;$('scenario-select').handlers.change();};
const type=(id,value)=>{$(id).value=value;$(id).handlers.input?.();};
const targets=()=>$('scenario-targets').children.filter(c=>c.children?.[0]?.type==='checkbox').map(c=>c.children[0]);
(async()=>{
  assert.equal(context.WWScenarioUIReady,true);
  // 기존 v1 입력은 그대로 열리고, 변환은 버튼을 눌렀을 때만 한다.
  await load(require('../examples/branch-approved-events.json'));
  assert.equal($('project-editor').hidden,true);assert.equal($('convert-project').disabled,false);
  assert.match($('estimate').textContent,/역할극 호출 6회.*요약 호출 0회/);
  await $('start').click();assert.equal($('map').children.length,2);
  $('convert-project').click();
  assert.equal($('project-editor').hidden,false);assert.equal($('scenario-select').children.length,1);
  assert.match($('project-status').textContent,/개정 1/);assert.equal($('map').children.length,2,'변환 전 결과를 s1 결과로 유지');
  // 추가: 현재 시나리오를 복사해 새 시나리오로 편집. 시작 상황·플레이어·선택은 시나리오별로 저장된다.
  $('add-scenario').click();
  assert.equal($('scenario-select').children.length,2);assert.match($('project-status').textContent,/s2.*개정 2/);
  assert.equal($('map').children.length,0,'새 시나리오에는 결과 없음');
  assert.equal($('event-rules').children.length,0,'승인 사건은 복사하지 않음');
  type('scenario-title','다음 날');type('scenario-opening','다음 날 아침 사서가 먼저 말을 걸었다.');type('scenario-goal','사서의 의심을 푼다');
  $('choice-a').value='어제 일을 사과한다.';$('choice-b').value='책을 본 때를 묻는다.';$('choice-c').value='말없이 열람실로 간다.';
  // 다른 시나리오로 갔다 와도 편집 내용 유지, 원래 시나리오의 선택·결과도 유지
  pick('s1');
  assert.equal($('choice-a').value,'사서에게 책을 옮겼다고 말한다.');assert.equal($('map').children.length,2);
  assert.equal($('event-rules').children.length,3);
  assert.match($('project-status').textContent,/개정 1 입력으로 실행.*그대로 보관/);
  pick('s2');
  assert.equal($('scenario-opening').value,'다음 날 아침 사서가 먼저 말을 걸었다.');assert.equal($('choice-c').value,'말없이 열람실로 간다.');
  // 잘못된 편집(선택 1개)은 저장하지 않고 이동을 막는다.
  $('choice-b').value='';pick('s1');
  assert.match($('project-status').textContent,/저장하지 못했습니다/);assert.equal($('scenario-select').value,'s2');
  $('choice-b').value='책을 본 때를 묻는다.';
  // 실행량: 편집 중 시나리오와 고른 시나리오를 나누고, 역할극·요약 호출을 따로 표시
  assert.match($('estimate').textContent,/한도 확인 통과.*편집 중 시나리오만: 선택 3개.*역할극 호출 9회 · 요약 호출 0회.*고른 시나리오 1개 실행: 역할극 호출 6회/);
  $('summaries-enabled').checked=true;$('summaries-enabled').handlers.change();
  assert.match($('estimate').textContent,/요약 호출 3회.*고른 시나리오 1개 실행: 역할극 호출 6회 · 요약 호출 2회/);
  $('summaries-enabled').checked=false;
  const [t1,t2]=targets();assert.equal(t1.checked,true);assert.equal(t2.checked,false,'기본 실행 대상은 처음 고른 시나리오 하나');
  t1.checked=false;t1.handlers.change();assert.equal(t1.checked,true,'실행 대상을 모두 끌 수 없음');
  t2.checked=true;t2.handlers.change();
  assert.match($('estimate').textContent,/고른 시나리오 2개 실행: 역할극 호출 15회/);
  // 한도 밖(시나리오 4개)은 추가 거부
  $('add-scenario').click();assert.equal($('scenario-select').children.length,3);assert.equal($('add-scenario').disabled,true);
  $('add-scenario').handlers.click();assert.equal($('scenario-select').children.length,3);
  $('delete-scenario').click();assert.equal($('scenario-select').children.length,2);
  // 고른 시나리오 실행: 실행 중 재실행 방지, 큐 상태 표시, 결과 저장·재열기
  const running=$('run-project').click();
  assert.equal($('run-project').disabled,true);assert.equal($('start').disabled,true);assert.equal($('scenario-select').disabled,true);
  $('run-project').handlers.click();await running;
  assert.match($('project-status').textContent,/프로젝트 실행 complete · s1 완료 · s2 완료/);
  $('save-project-result').click();const saved=await blob();
  require('../extension/project-engine.js').validateResult(saved);assert.deepEqual(saved.queue.map(q=>q.status),['complete','complete']);
  assert.equal(saved.scenarios[1].result.input.choices.length,3);
  $('save-project').click();const projectFile=await blob();
  assert.ok(projectFile.revision>=3);require('../extension/project-engine.js').validate(projectFile);
  // 저장한 결과 다시 열기 → 시나리오별 결과 복원
  await load({format:'invalid'});assert.match($('status').textContent,/실패/);
  await load(saved);
  assert.equal($('project-editor').hidden,false);assert.equal($('map').children.length,2);
  pick('s2');assert.equal($('map').children.length,3);
  // 잘못된 버전 프로젝트는 거부하고 현재 화면을 유지
  await load({...projectFile,version:'9.9'});assert.match($('status').textContent,/불러오기 실패.*버전/);assert.equal($('scenario-select').children.length,2);
  // 단일 입력을 다시 열면 프로젝트 모드에서 나온다.
  await load(require('../examples/story-input-mock.json'));assert.equal($('project-editor').hidden,true);
  console.log('PASS: 시나리오 추가·수정·삭제·시나리오별 선택 보관·잘못된 편집 차단·결과 원래 개정본 보존·한도·역할극/요약 예상량·고른 시나리오만 실행·중복 실행 방지·저장/재열기 (DOM 대역)');
})().catch(error=>{console.error(error);process.exitCode=1;});
