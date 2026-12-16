"use strict";
const assert=require('node:assert/strict'),{assessVNProbe}=require('../extension/vn-probe.js');
const placeholder='예) *그의 말에 기쁜 듯 살짝 웃으며, 눈을 마주본다.* 고마워, 나도 즐거웠어';
const choices={screenLabel:'choices',includesValues:true,frames:[{fields:[{tag:'textarea',placeholder,value:''}],regions:[{role:'tabpanel',text:'선택지 2/4'}]}]};
assert.equal(assessVNProbe(choices).readyForReview,false);assert.equal(assessVNProbe(choices).issues.length,2);
const full=structuredClone(choices);full.frames[0].fields=[{tag:'textarea',placeholder,value:'함께 간다.'},{tag:'textarea',placeholder,value:'먼저 기다린다.'}];assert.equal(assessVNProbe(full).readyForReview,true);
const intro={screenLabel:'intro',includesValues:false,frames:[{fields:[{tag:'textarea',id:'dynamic-direction',placeholder:'첫 장면의 상황, 분위기, 전개를 적어 주세요.',ancestors:[{role:'dialog',id:'dialog'}]}],regions:[{role:'dialog',id:'dialog'}]}]};
const bad=assessVNProbe(intro);assert.ok(bad.issues.some(s=>s.includes('원문')));assert.ok(bad.issues.some(s=>s.includes('생성 요청')));
const turn={screenLabel:'intro',includesValues:true,frames:[{fields:[{tag:'div',contentEditable:true,value:'안녕하세요.',ancestors:[{role:'dialog',id:'dialog'}]}],regions:[{role:'dialog',id:'dialog'}]}]};assert.equal(assessVNProbe(turn).readyForReview,true);turn.frames[0].fields[0].value='';assert.equal(assessVNProbe(turn).readyForReview,false);
console.log('PASS: 접힌/빈 선택지·원문 미포함·생성 요청창·빈 인트로 감지·자료 준비 판정');

// Deeply nested real editor fields must retain their enclosing dialog.
const deep=structuredClone(turn);deep.frames[0].fields[0]={tag:'textarea',value:'장면 설명',ancestors:[{role:'tabpanel'}],enclosingDialog:{role:'dialog',id:'dialog'}};assert.equal(assessVNProbe(deep).readyForReview,true);deep.frames[0].fields[0].enclosingDialog.id='other';assert.equal(assessVNProbe(deep).readyForReview,false);
