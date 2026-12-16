'use strict';
// E05-T03·T04: 지도 접기·선택/상태/이어보기 필터·요약 표시와 근거 이동·상세 패널(정확한 실행/턴, 모델·시드·선택·미완결) (DOM 대역, 실제 HTML 스크립트 순서)
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const B=require('../extension/branch-engine.js'),M=require('../extension/map-engine.js');
class Element{constructor(){this.value='';this.children=[];this.disabled=false;this.handlers={};this.attrs={};this.hidden=false;this.checked=false;}
  append(...c){this.children.push(...c);}replaceChildren(...c){this.children=[...c];}addEventListener(n,f){this.handlers[n]=f;}setAttribute(n,v){this.attrs[n]=v;}querySelector(){return null;}focus(){}scrollIntoView(){}click(){return this.handlers.click?.();}}
const html=fs.readFileSync(require.resolve('../extension/branch.html'),'utf8');
const elements=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new Element()]));
elements.get('map-choice').value='all';elements.get('map-status').value='all';elements.get('map-continuations').checked=true;
const context={AbortController,AbortSignal,Blob,setTimeout,clearTimeout,structuredClone,URL:{createObjectURL:()=>'blob:x',revokeObjectURL(){}},window:{addEventListener(){}},
  document:{getElementById:id=>elements.get(id),createElement:()=>new Element(),querySelectorAll:()=>[...elements.values()]}};
vm.createContext(context);
for(const m of html.matchAll(/<script src="([^"]+)"/g))vm.runInContext(fs.readFileSync(require.resolve('../extension/'+m[1]),'utf8'),context,{filename:m[1]});
const $=id=>elements.get(id);
const text=el=>[el.textContent||'',...el.children.map(text)].join(' ');
const all=(el,fn,out=[])=>{if(fn(el))out.push(el);for(const c of el.children)all(c,fn,out);return out;};
(async()=>{
  // 실행 하나는 완료(요약 포함), 다른 선택은 실패한 결과
  const input=structuredClone(require('../examples/branch-approved-events.json'));input.story.provider={kind:'ollama',model:'qwen3:8b'};
  let n=0;const raw=await B.run(input,{generate:async()=>{if(++n>3)throw new Error('offline');return {say:`대사 ${n}`,action:`행동 ${n}`};}});
  const summarized=(await M.summarize(raw,{choiceId:'honest',continuationId:null,runId:'run_1'},{generate:async()=>({title:'고백 장면',text:'방문자가 고백을 시도했다.',evidenceTurnIds:['r1_t1','r1_t3']})})).result;
  const withChild=await B.continueRun(summarized,{parent:{choiceId:'honest',runId:'run_1'},action:'편지를 보여준다.',rounds:1},{generate:async()=>({say:'네',action:'고개를 끄덕인다.'})});
  await $('file').handlers.change({target:{files:[{size:1000,text:async()=>JSON.stringify(withChild)}],value:'x'}});
  assert.equal($('map').children.length,2);
  assert.equal($('map-choice').children.length,3,'선택 필터 목록: 전체+선택 2개');
  assert.match($('map-count').textContent,/실행 3개.*이어보기 1/);
  const honest=$('map').children[0],wait=$('map').children[1];
  // 접기: 실행마다 턴 목록을 details로 접고 펼친다
  const folds=all(honest,e=>e.open===true);assert.ok(folds.length>=2);assert.match(text(folds[0].children[0]),/턴 4개 · 접기\/펼치기/);
  // 끝 표시: 완료는 결말 아님, 실패는 미완결
  assert.match(text(honest),/지정 라운드 종료 · 결말 판정 아님/);assert.match(text(wait),/실패 · 미완결/);assert.ok(!/결말입니다/.test(text($('map'))));
  // 요약 표시와 근거 이동
  assert.match(text(honest),/모델 요약\(확정 아님\) · 고백 장면/);
  const evidence=all(honest,e=>/^근거 r1_t3$/.test(e.textContent||''))[0];evidence.click();
  assert.match(text($('detail')),/선택한 턴 r1_t3/);
  assert.equal(all($('detail'),e=>e.attrs['data-selected']==='true').length,1);
  // 상세: 모델·시드·선택·미완결
  assert.match(text($('detail')),/선택 honest · run_1 · seed 7 · complete · ollama \/ qwen3:8b/);
  const failedTurn=all(wait,e=>e.handlers.click&&/행동|사서의 질문에/.test(e.textContent||''))[0];failedTurn.click();
  assert.match(text($('detail')),/선택 wait · run_1 · seed 7 · failed/);assert.match(text($('detail')),/실패 · 미완결: 이 실행은 끝까지 진행되지 않았습니다/);
  assert.ok(all(wait,e=>/이 실행 장면 요약 만들기/.test(e.textContent||'')).length===1,'요약 없는 실행에는 요약 버튼');
  // 필터: 선택
  $('map-choice').value='wait';$('map-choice').handlers.change();
  assert.equal($('map').children.length,1);assert.match(text($('map')),/사서의 질문에 대답을 미룬다/);
  // 필터: 상태
  $('map-choice').value='all';$('map-status').value='complete';$('map-status').handlers.change();
  assert.ok(!/실패 · 미완결/.test(text($('map'))));assert.match($('map-count').textContent,/실행 2개/);
  $('map-status').value='incomplete';$('map-status').handlers.change();
  assert.ok(/실패 · 미완결/.test(text($('map'))) && !/결말 판정 아님/.test(text($('map'))));
  // 필터: 이어보기 숨기기
  $('map-status').value='all';$('map-continuations').checked=false;$('map-continuations').handlers.change();
  assert.ok(!/이어보기 c1/.test(text($('map'))));
  $('map-continuations').checked=true;$('map-continuations').handlers.change();assert.ok(/이어보기 c1/.test(text($('map'))));
  // 이어보기 실행 상세: 부모 위치와 시드
  const childTurn=all($('map'),e=>e.handlers.click&&/편지를 보여준다/.test(e.textContent||'')&&/1 · 플레이어/.test(e.textContent||''))[0];childTurn.click();
  assert.match(text($('detail')),/부모: 선택 HONEST · run_1의 마지막 턴/);assert.match(text($('detail')),/선택한 턴 c1_r1_t1/);
  console.log('PASS: 실행별 접기·완료/미완결 끝 표시·요약과 근거 턴 이동·상세(정확한 실행/턴·모델·시드·선택·미완결)·선택/상태/이어보기 필터 (DOM 대역)');
})().catch(e=>{console.error(e);process.exitCode=1;});
