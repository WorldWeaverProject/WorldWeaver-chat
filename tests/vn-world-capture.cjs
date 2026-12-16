"use strict";
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {WWVNWorld}=require('../extension/vn-world-capture.js');
const code=fs.readFileSync(require.resolve('../extension/vn-world-capture.js'),'utf8');
function capture(field){const ctx={URL,location:{href:'https://labs.zeta-ai.io/ko/vn/plots/test/edit'},document:{getElementById:id=>{assert.equal(id,'world-setting');return field;}}};vm.createContext(ctx);vm.runInContext(code,ctx);return vm.runInContext('captureVNWorldPage()',ctx);}
const field=value=>({tagName:'TEXTAREA',name:'worldSetting',value,getClientRects:()=>[1]});
const raw=capture(field('연결 확인용 세계관입니다.'));
assert.equal(raw.status,'collected');assert.equal(raw.value,'연결 확인용 세계관입니다.');
assert.equal(capture(field('')).status,'empty');assert.equal(capture(null).status,'not-collected');assert.equal(capture({...field('wrong'),name:'other'}).status,'not-collected');
const selected=WWVNWorld.select([{frameId:0,result:{supported:false}},{frameId:12,result:raw}]);assert.equal(selected.plotId,'test');assert.equal(selected.frameId,12);
assert.throws(()=>WWVNWorld.select([{frameId:1,result:raw},{frameId:2,result:raw}]));
for(const modify of [r=>r.origin='https://other.example',r=>r.value='',r=>r.plotId='different',r=>r.capturedAt='invalid',r=>r.value='x'.repeat(4001)]){const bad=structuredClone(raw);modify(bad);assert.throws(()=>WWVNWorld.select([{frameId:1,result:bad}]));}
console.log('PASS: 검증된 VN 세계관만 읽기·빈/미수집 구분·유일 프레임·출처/상태/길이 검사');

const titleContext={URL,location:{href:'https://labs.zeta-ai.io/ko/vn/plots/test/edit'},document:{getElementById:id=>{assert.equal(id,'about-title');return {tagName:'INPUT',type:'text',value:'테스트 제목',getClientRects:()=>[1]};}}};
vm.createContext(titleContext);vm.runInContext(code,titleContext);const titleRaw=vm.runInContext("captureVNWorldPage('title')",titleContext);assert.equal(titleRaw.value,'테스트 제목');assert.equal(WWVNWorld.select([{frameId:1,result:titleRaw}],'title').scope,'vn-title-only');assert.throws(()=>WWVNWorld.select([{frameId:1,result:titleRaw}]));assert.throws(()=>WWVNWorld.select([{frameId:1,result:{...titleRaw,value:'x'.repeat(21)}}],'title'));
console.log('PASS: VN 제목 필드·세계관 scope 분리·제목 길이 제한');
