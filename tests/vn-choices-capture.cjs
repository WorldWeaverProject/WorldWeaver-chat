"use strict";
const assert=require('node:assert/strict'),vm=require('node:vm'),{captureVNChoicesPage,WWVNChoices}=require('../extension/vn-choices-capture.js');
const placeholder='예) *그의 말에 기쁜 듯 살짝 웃으며, 눈을 마주본다.* 고마워, 나도 즐거웠어';
const section={innerText:'선택지 2/4'};
const fields=[2,1].map(index=>({value:'선택 '+index,getClientRects:()=>[1],getAttribute:()=>placeholder,parentElement:{innerText:'선택지 '+index+'\n9/100',parentElement:null},closest:()=>section}));
fields.push({value:'보조 입력',getClientRects:()=>[1],getAttribute:()=>null});
const ctx={URL,location:{href:'https://labs.zeta-ai.io/ko/vn/plots/test/edit'},document:{querySelectorAll:()=>fields}};
const raw=vm.runInNewContext('('+captureVNChoicesPage.toString()+')()',ctx),select=r=>WWVNChoices.select([{frameId:1,result:r}]);
assert.equal(select(raw).choices[0].action,'선택 1');
for(const mutate of [r=>r.total=3,r=>r.choices[0].index=1,r=>r.choices[0].action='',r=>r.choices[0].action='x'.repeat(101),r=>r.origin='https://example.com',r=>r.plotId='other',r=>r.choices[0].action=r.choices[1].action]){const bad=structuredClone(raw);mutate(bad);assert.throws(()=>select(bad));}
assert.throws(()=>WWVNChoices.select([{frameId:1,result:raw},{frameId:2,result:raw}]));
ctx.location.href='https://zeta-ai.io/ko/zeta-labs';assert.equal(vm.runInNewContext('('+captureVNChoicesPage.toString()+')()',ctx).supported,false);
console.log('PASS: 실제 placeholder·카드 번호 정렬·보조 입력 제외·빈값/중복/접힘/다른 출처 거부·프레임 모호성 차단');
