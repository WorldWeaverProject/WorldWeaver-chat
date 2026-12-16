"use strict";
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
async function scenario(tab,granted=true,frames=[{frameId:8,result:{supported:true,known:{'world-setting':{status:'empty'}}}}]) {
 const elements=new Map(['grant','probe','values','status','report','save','probe-kind'].map(id=>[id,{handlers:{},disabled:false,checked:false,addEventListener(name,fn){this.handlers[name]=fn;}}]));
 elements.get('probe-kind').value='intro';
 let injected=0,request=null;
 const context={URL,document:{getElementById:id=>elements.get(id)},chrome:{tabs:{query:async()=>[tab]},permissions:{contains:async args=>{assert.equal(args.origins.length,2);return granted;},request:async args=>{request=args;return true;}},scripting:{executeScript:async args=>{injected++;assert.equal(args.target.allFrames,true);return frames;}}}};
 vm.createContext(context);vm.runInContext(fs.readFileSync(require.resolve('../extension/vn-probe.js'),'utf8'),context);vm.runInContext(fs.readFileSync(require.resolve('../extension/diagnostics.js'),'utf8'),context);
 await elements.get('probe').handlers.click();return {elements,injected,grant:async()=>{await elements.get('grant').handlers.click();return request;}};
}
(async()=>{
 for(const tab of [{id:1},{id:1,url:'https://zeta-ai.io/ko/zeta-labs?to=%2Fko%2Fvn%2Fcreate'},{id:1,url:'https://labs.zeta-ai.io/ko/vn/plots/test/edit'}]) {
  const result=await scenario(tab);assert.equal(result.injected,1);assert.equal(result.elements.get('save').disabled,false);assert.ok(result.elements.get('status').textContent.includes('성공'));assert.equal(JSON.parse(result.elements.get('report').textContent).screenLabel,'intro');
 }
 const other=await scenario({id:1,url:'https://other.example/'});assert.equal(other.injected,0);assert.ok(other.elements.get('status').textContent.includes('아닙니다'));
 const denied=await scenario({id:1},false);assert.equal(denied.injected,0);assert.ok(denied.elements.get('status').textContent.includes('권한'));assert.equal((await denied.grant()).origins.length,2);
 const missing=await scenario({id:1},true,[{frameId:0,result:{supported:false}}]);assert.ok(missing.elements.get('status').textContent.includes('0개'));assert.equal(missing.elements.get('save').disabled,true);
 console.log('PASS: tab.url 누락·제타 래퍼·labs 직접 경로·다른 사이트 거부·양쪽 권한·프레임 없음');
})().catch(error=>{console.error(error);process.exitCode=1;});
