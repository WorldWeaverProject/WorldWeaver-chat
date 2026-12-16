const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../extension/vn-probe.js'),'utf8');
function probe(url,fields,include=false){const ctx={URL,location:{href:url},document:{querySelectorAll:()=>fields}};vm.createContext(ctx);vm.runInContext(source,ctx);return vm.runInContext(`probeVNFrame(${include})`,ctx);}
const field=(id,value,type='text',visible=true)=>({id,value,type,tagName:'TEXTAREA',name:'',getClientRects:()=>visible?[1]:[],getAttribute:()=>null});
const url='https://labs.zeta-ai.io/ko/vn/plots/test-plot/edit';
const report=probe(url,[field('world-setting','PRIVATE_WORLD'),field('about-title',''),field('secret','PASSWORD','password'),field('hidden','HIDDEN','text',false)]);
assert.equal(report.plotId,'test-plot');assert.equal(report.known['world-setting'].status,'collected');assert.equal(report.known['about-title'].status,'empty');assert.equal(report.known['about-long-desc'].status,'not-collected');assert.equal(report.fields.length,2);assert.ok(!JSON.stringify(report).includes('PRIVATE_WORLD'));assert.ok(!JSON.stringify(report).includes('PASSWORD'));
const raw=probe(url,[field('world-setting','PRIVATE_WORLD')],true);assert.equal(raw.known['world-setting'].value,'PRIVATE_WORLD');
assert.equal(probe('https://zeta-ai.io/ko/zeta-labs',[]).supported,false);assert.equal(probe('https://other.example/ko/vn/plots/test/edit',[]).supported,false);
console.log('PASS: VN 경로·플롯 ID·실제/빈/미수집 구분·기본 원문 비노출·비밀번호/숨김 제외');
