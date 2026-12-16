'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const engine=require('../extension/branch-engine.js');
const fixture=()=>({format:'worldweaver.branch-input',version:'1.0',story:structuredClone(require('../examples/story-input-mock.json')),
  choices:[{id:'a',action:'비밀을 고백한다.'},{id:'b',action:'비밀을 숨긴다.'}]});
(async()=>{
  const input=fixture(),before=JSON.stringify(input),progress=[];
  input.story.provider={kind:'ollama',model:'test'};
  const requests=[];
  const result=await engine.run(input,{generate:async messages=>{
    const context=JSON.parse(messages[1].content);requests.push(context);
    const choice=context.history[0].action;
    assert.ok(context.history.every(turn=>turn.action===choice || turn.action.startsWith(choice)));
    return {say:'반응',action:`${choice} 이후의 행동 ${requests.length}`};
  },onProgress:p=>progress.push(p)});
  assert.equal(result.status,'complete');
  assert.equal(requests.length,20); // 2 choices * 2 runs * (3 rounds * 2 actors - 1 fixed choice)
  assert.deepEqual(result.branches.map(b=>b.batch.runs.map(r=>r.seed)),[[7,8],[7,8]]);
  assert.equal(result.branches[0].batch.runs[0].turns[0].kind,'user-choice');
  assert.equal(result.branches[1].batch.runs[0].turns[0].action,input.choices[1].action);
  const secretInput=fixture();secretInput.story.provider={kind:'ollama',model:'test'};secretInput.story.runs=1;
  secretInput.choices[0].privateIntent='PRIVATE_MARKER_A';secretInput.choices[1].privateIntent='PRIVATE_MARKER_B';
  let playerPrompts=0,characterPrompts=0;
  await engine.run(secretInput,{generate:async messages=>{
    const player=messages[0].content.includes('당신의 ID: player');
    if(player){playerPrompts++;assert.ok(messages[0].content.includes('PRIVATE_MARKER_'));}
    else{characterPrompts++;assert.ok(!JSON.stringify(messages).includes('PRIVATE_MARKER_'));}
    return {say:'다음 행동을 묻는다.',action:'상대의 답을 기다린다.'};
  }});
  assert.ok(playerPrompts>0 && characterPrompts>0);
  assert.equal(progress.at(-1).calls,progress.at(-1).total);
  engine.validateResult(result);
  const bad=structuredClone(result);bad.branches[0].batch.runs[0].turns[0].action='wrong';assert.throws(()=>engine.validateResult(bad));
  const duplicate=structuredClone(result);duplicate.branches.push(duplicate.branches[0]);assert.throws(()=>engine.validateResult(duplicate));
  const broken=structuredClone(result);broken.branches[0].batch.runs[0].turns[1].actorId='unknown';assert.throws(()=>engine.validateResult(broken));
  const invalid=fixture();invalid.choices[1].id='a';assert.throws(()=>engine.validate(invalid));
  const abort=new AbortController();
  const cancelled=await engine.run(input,{signal:abort.signal,generate:async()=>{abort.abort();return {say:'',action:'중단'};}});
  assert.equal(cancelled.status,'cancelled');assert.equal(cancelled.branches.length,1);
  assert.equal(cancelled.branches[0].batch.runs[0].turns.length,1); // completed fixed choice is preserved
  engine.validateResult(cancelled);
  const failed=await engine.run(input,{generate:async()=>{throw new Error('offline');}});
  assert.equal(failed.status,'failed');assert.equal(failed.branches[0].batch.runs[0].turns.length,1);
  engine.validateResult(failed);
  const mock=fixture();const mockBefore=JSON.stringify(mock);await engine.run(mock);assert.equal(JSON.stringify(mock),mockBefore);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ww-branch-'));
  try{
    const inputPath=path.join(dir,'input.json'),output=path.join(dir,'output.json');fs.writeFileSync(inputPath,JSON.stringify(mock));
    const cli=spawnSync(process.execPath,[path.join(__dirname,'../scripts/run-branch.cjs'),inputPath,output],{encoding:'utf8'});
    assert.equal(cli.status,0,cli.stderr);engine.validateResult(JSON.parse(fs.readFileSync(output,'utf8')));
    assert.notEqual(spawnSync(process.execPath,[path.join(__dirname,'../scripts/run-branch.cjs'),inputPath,output]).status,0);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
  console.log('PASS: 선택 주입·분기/반복 독립성·대응 시드·오류/취소 보존·결과 참조 검사·CLI 왕복/덮어쓰기 방지');
})().catch(error=>{console.error(error);process.exitCode=1;});
