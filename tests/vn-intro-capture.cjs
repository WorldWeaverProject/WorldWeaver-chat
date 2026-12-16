"use strict";
const assert=require('node:assert/strict'),vm=require('node:vm'),{captureVNIntroPage,WWVNIntro}=require('../extension/vn-intro-capture.js');
function fixture(){
 const panel={id:'radix-_r_l0_-content-dialogue',innerText:'배경 추가\n변화 없음\n\n내레이터'};
 const card={innerText:'#1\n대화형\n연출형\n배경 추가\n변화 없음\n\n내레이터',parentElement:null};
 const field={value:'도서관이 닫히기 직전이다.',getClientRects:()=>[1],getAttribute:()=> '대사 또는 행동을 입력하세요',closest:()=>panel,parentElement:card};
 const dialog={innerText:'캐릭터 선택\n대사 추가 1/50\n14 / 3,000자',getClientRects:()=>[1],querySelectorAll:()=>[field],contains:p=>p===panel};card.parentElement=dialog;
 const ctx={URL,location:{href:'https://labs.zeta-ai.io/ko/vn/plots/test/edit'},document:{querySelectorAll:()=>[dialog]}};
 return {panel,card,field,dialog,ctx,read:()=>vm.runInNewContext('('+captureVNIntroPage.toString()+')()',ctx)};
}

const f=fixture(),raw=f.read(),select=r=>WWVNIntro.select([{frameId:12,result:r}]);assert.equal(select(raw).turns[0].text,f.field.value);
f.dialog.innerText='턴 추가 (1/50)';f.card.innerText='#\n1\n대화형';assert.equal(select(f.read()).turns[0].index,1);
f.dialog.innerText='턴 추가 (2/50)';assert.throws(()=>select(f.read()),/모두 읽지/);f.dialog.innerText='대사 추가 1/50';
f.field.value='';assert.throws(()=>select(f.read()),/모든.*비어/);f.field.value='원문';
f.panel.innerText='사서';assert.throws(()=>select(f.read()),/화자/);f.panel.innerText='내레이터';
f.panel.id='radix-content-cutscene';assert.throws(()=>select(f.read()),/구조/);f.panel.id='radix-content-dialogue';
f.field.getAttribute=()=> '첫 장면의 상황, 분위기, 전개를 적어 주세요.';assert.throws(()=>select(f.read()),/생성 요청/);
const multi=structuredClone(raw);multi.total=3;multi.turns=[{index:1,speaker:'내레이터',kind:'dialogue',text:'첫 문장'},{index:2,speaker:'내레이터',kind:'dialogue',text:'  '},{index:3,speaker:'내레이터',kind:'dialogue',text:'마지막 문장'}];
assert.equal(select(multi).turns.length,3);assert.equal(WWVNIntro.opening(multi),'[#1 · 내레이터]\n첫 문장\n\n[#3 · 내레이터]\n마지막 문장');assert.ok(WWVNIntro.preview(multi).includes('#2 · 내레이터 · 빈 턴'));
const second=fixture();second.card.innerText='#2\n대화형';second.field.value='';second.card.parentElement=f.dialog;f.field.getAttribute=()=> '대사 또는 행동을 입력하세요';f.dialog.innerText='턴 추가 (2/50)';f.dialog.querySelectorAll=()=>[f.field,second.field];f.dialog.contains=p=>p===f.panel || p===second.panel;
assert.equal(select(f.read()).turns[1].text,'');assert.equal(WWVNIntro.opening(select(f.read())),f.field.value);
const allEmpty=structuredClone(multi);allEmpty.turns.forEach(t=>t.text='  ');assert.throws(()=>select(allEmpty),/모든.*비어/);
const limit=structuredClone(raw);limit.total=50;limit.turns=Array.from({length:50},(_,i)=>({index:i+1,speaker:'내레이터',kind:'dialogue',text:i===49?'마지막':''}));assert.equal(select(limit).turns.length,50);assert.equal(WWVNIntro.opening(limit),'마지막');

for(const mutate of [r=>r.plotId='other',r=>r.turns[0].text='x'.repeat(3001),r=>r.turns[0].index=2,r=>r.total=2,r=>r.turns[0].speaker='사서']){const bad=structuredClone(raw);mutate(bad);assert.throws(()=>select(bad));}
assert.throws(()=>WWVNIntro.select([{frameId:1,result:raw},{frameId:2,result:raw}]));
const reversed=structuredClone(multi);reversed.turns.reverse();assert.throws(()=>select(reversed),/순서/);
f.ctx.location.href='https://example.com';assert.equal(f.read().supported,false);
console.log('PASS: 여러 턴 실제 추출·번호/순서 보존·중간/마지막 빈 턴 미리보기/제외·전체 빈값/부분수집/출처/화자/생성 요청 거부');
