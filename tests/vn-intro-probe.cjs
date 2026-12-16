"use strict";
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const code=fs.readFileSync(require.resolve('../extension/vn-probe.js'),'utf8');
function element(tag,attrs={},text='',value){return {tagName:tag,id:attrs.id || '',name:attrs.name || '',type:attrs.type,innerText:text,...(value!==undefined?{value}:{}),getAttribute:key=>attrs[key] ?? null,getClientRects:()=>[1]};}
const region=element('DIV',{role:'dialog',id:'intro-dialog'},'PRIVATE_INTRO '+ 'x'.repeat(12010));
const card=element('DIV',{'data-testid':'turn-card'},'PRIVATE_CONTEXT');card.parentElement=region;
const rich=element('DIV',{contenteditable:'true',role:'textbox'},'PRIVATE_DIALOGUE');rich.parentElement=card;
const speaker=element('BUTTON',{role:'combobox'},'PRIVATE_SPEAKER');speaker.parentElement=card;
const choice=element('TEXTAREA',{name:'choice'},'', 'PRIVATE_CHOICE');choice.parentElement=card;choice.labels=[{innerText:'선택지 1'}];
function probe(include){const ctx={URL,location:{href:'https://labs.zeta-ai.io/ko/vn/plots/test/edit'},document:{querySelectorAll:selector=>selector==='[role="dialog"],[role="tabpanel"]'?[region]:[rich,speaker,choice]}};vm.createContext(ctx);vm.runInContext(code,ctx);return vm.runInContext(`probeVNFrame(${include})`,ctx);}
const hidden=probe(false);assert.ok(!JSON.stringify(hidden).includes('PRIVATE_'));assert.equal(hidden.fields[0].length,'PRIVATE_DIALOGUE'.length);assert.equal(hidden.fields[0].ancestors[0].testId,'turn-card');assert.equal(hidden.regions[0].role,'dialog');
const full=probe(true);assert.equal(full.fields[0].value,'PRIVATE_DIALOGUE');assert.equal(full.fields[1].value,'PRIVATE_SPEAKER');assert.equal(full.fields[2].value,'PRIVATE_CHOICE');assert.equal(full.fields[2].labels[0],'선택지 1');assert.equal(full.fields[0].ancestors[0].textSnippet,'PRIVATE_CONTEXT');assert.equal(full.regions[0].truncated,true);assert.equal(full.regions[0].text.length,12000);
console.log('PASS: 인트로 리치텍스트·화자 표시·카드 관계·선택지 라벨·기본 원문 비노출·문맥 잘림 명시');
