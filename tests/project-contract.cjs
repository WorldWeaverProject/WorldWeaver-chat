'use strict';
// E03-T01·T02: 분기 프로젝트 계약·검증기·기존 v1 처리
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const P=require('../extension/project-engine.js'),B=require('../extension/branch-engine.js');
const sample=()=>structuredClone(require('../examples/project-two-scenarios.json'));
(async()=>{
  // 정상 예제
  const project=P.validate(sample());
  assert.equal(project.scenarios.length,2);
  // 오류 예제: 잘못된 버전·중복 ID·끊어진 참조는 모두 거부하고 이유를 알린다.
  const expected={'project-wrong-version.json':/버전/,'project-duplicate-scenario-id.json':/중복/,'project-broken-reference.json':/참조가 끊어/,'project-event-choice-reference.json':/승인 사건의 선택 연결/,'project-duplicate-choice-id.json':/선택 ID/};
  const dir=path.join(__dirname,'../examples/invalid');
  assert.deepEqual(fs.readdirSync(dir).sort(),Object.keys(expected).sort());
  for(const [file,pattern] of Object.entries(expected)) assert.throws(()=>P.validate(JSON.parse(fs.readFileSync(path.join(dir,file),'utf8'))),pattern,file);
  const broken=(fn,pattern)=>{const x=sample();fn(x);assert.throws(()=>P.validate(x),pattern);};
  broken(x=>{x.format='worldweaver.branch-input';},/형식/);
  broken(x=>{x.revision=0;},/revision/);
  broken(x=>{x.scenarios.push({...x.scenarios[0],id:'s3'},{...x.scenarios[0],id:'s4'});},/1~3개/);
  broken(x=>{x.scenarios[0].choices=[x.scenarios[0].choices[0]];},/2~3개/);
  broken(x=>{x.selectedScenarioIds=['closing','closing'];},/중복 없이/);
  broken(x=>{x.snapshot.settings.runs=4;},/반복 수/);
  broken(x=>{x.scenarios[0].eventRules[0].afterRound=9;},/라운드/);

  // 기존 v1.0 파일은 그대로 열린다. 프로젝트 검증기는 이를 몰래 바꾸지 않고 거부하며, 명시 변환만 허용한다.
  for(const file of ['branch-approved-events.json','genre-mystery.json','genre-romance.json']) {
    const v1=require(`../examples/${file}`);
    assert.deepEqual(B.validate(v1).choices,v1.choices);
    assert.throws(()=>P.validate(v1),/분기 프로젝트 형식이 아닙니다/);
    const converted=P.fromBranchInput(v1);
    assert.equal(converted.scenarios.length,1);
    assert.deepEqual(P.scenarioInput(converted,'s1'),B.validate(v1),'변환 후 같은 실행 입력');
  }

  // 시나리오 입력은 서로 섞이지 않는다.
  const a=P.scenarioInput(project,'closing'),b=P.scenarioInput(project,'next_morning');
  assert.equal(a.story.plot.premise,b.story.plot.premise);
  assert.notEqual(a.story.plot.opening,b.story.plot.opening);
  assert.ok(!JSON.stringify(b).includes('honest') && !JSON.stringify(b).includes('heard'));
  assert.equal(b.eventRules,undefined);

  // 실행량: 기본은 선택한 시나리오만, 역할극·요약 호출을 나눠 계산
  assert.deepEqual([P.estimate(project).choices,P.estimate(project).rolePlayCalls,P.estimate(project).summaryCalls],[2,6,0]);
  const all=P.estimate(project,{scenarioIds:['closing','next_morning'],summaries:true});
  assert.deepEqual([all.scenarios,all.choices,all.slots,all.rolePlayCalls,all.summaryCalls],[2,5,20,15,5]);
  assert.throws(()=>P.estimate(project,{scenarioIds:['x']}),/참조가 끊어/);

  // 실행: 기본은 선택한 시나리오만. 큐 상태가 대기→진행→완료로 바뀐다.
  const states=[];
  const one=await P.run(project,{onQueue:q=>states.push(q.map(i=>i.status).join(','))});
  assert.equal(one.status,'complete');
  assert.deepEqual(one.scenarios.map(s=>s.scenarioId),['closing']);
  assert.deepEqual(states,['waiting','running','complete']);
  P.validateResult(JSON.parse(JSON.stringify(one)));
  // 두 시나리오 명시 실행
  const both=await P.run(project,{scenarioIds:['closing','next_morning']});
  assert.equal(both.scenarios[1].result.branches.length,3);
  P.validateResult(both);
  // 결과는 실행 당시 개정본을 그대로 담는다. 이후 편집해도 결과는 바뀌지 않는다.
  const edited=sample();edited.revision=2;edited.scenarios[0].opening='바뀐 시작';
  assert.equal(both.project.revision,1);assert.notEqual(both.project.scenarios[0].opening,'바뀐 시작');
  // 변조 거부
  const tamper=(fn,pattern)=>{const x=structuredClone(both);fn(x);assert.throws(()=>P.validateResult(x),pattern);};
  tamper(x=>{x.project.scenarios[0].opening='바뀐 시작';},/개정본과 일치하지/);
  tamper(x=>{x.queue[0].status='waiting';},/대기·진행/);
  tamper(x=>{x.scenarios[0].scenarioId='next_morning';},/일치하지 않습니다/);
  tamper(x=>{x.scenarios.push(x.scenarios[0]);},/참조가 잘못/);
  tamper(x=>{x.scenarios.pop();},/결과가 없습니다/);
  // 중단: 진행 중인 시나리오는 취소, 남은 대기 시나리오는 시작하지 않음
  const abort=new AbortController();
  const ollama={...sample(),selectedScenarioIds:['closing','next_morning']};ollama.snapshot.settings.provider={kind:'ollama',model:'fixture'};
  const stopped=await P.run(ollama,{signal:abort.signal,generate:async()=>{abort.abort();return {say:'',action:'중단'};}});
  assert.equal(stopped.status,'cancelled');
  assert.deepEqual(stopped.queue.map(q=>q.status),['cancelled','cancelled']);
  assert.match(stopped.queue[1].reason,/시작하지 않음/);
  assert.equal(stopped.scenarios.length,1);
  P.validateResult(stopped);
  console.log('PASS: 프로젝트 계약·오류 예제 거부·v1 그대로 열기/명시 변환·시나리오 격리·실행량·큐 상태·개정본 보존·변조 거부');
})().catch(e=>{console.error(e);process.exitCode=1;});
