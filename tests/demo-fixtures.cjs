"use strict";
// 시연 사례 파일(examples/demo)은 Ollama 없이 비교 화면에서 바로 열 수 있어야 한다.
const assert=require('node:assert/strict'),B=require('../extension/branch-engine.js'),M=require('../extension/map-engine.js');
for(const name of ['before','after']){
  const input=B.validate(require(`../examples/demo/romance-${name}.input.json`));
  const result=B.validateResult(require(`../examples/demo/${name}.json`));
  assert.equal(JSON.stringify(result.input),JSON.stringify(input),`${name}: 결과의 입력 = 시연 입력`);
  assert.equal(result.status,'complete');assert.equal(result.input.story.provider.model,'qwen3:8b');
  assert.ok(result.branches.every(b=>b.batch.generation.dialoguePolicy==='free-reviewed-v1'));
  const map=M.build(result);assert.ok(map.nodes.length>20);
}
const before=require('../examples/demo/romance-before.input.json'),after=require('../examples/demo/romance-after.input.json');
const changed=after.story.plot.characters.filter((c,i)=>c.description!==before.story.plot.characters[i].description).map(c=>c.id);
assert.deepEqual(changed,['owner','sibling'],'전후 차이는 인물 설정 두 곳뿐');
assert.equal(JSON.stringify({...after,story:{...after.story,plot:{...after.story.plot,characters:[]}}}),JSON.stringify({...before,story:{...before.story,plot:{...before.story.plot,characters:[]}}}));
console.log('PASS: 시연 사례 전/후 결과 파일 검증·지도 변환, 전후 차이는 인물 설정뿐');
