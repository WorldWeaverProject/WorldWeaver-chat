'use strict';
// E03 분기 프로젝트 CLI: 기본은 프로젝트에서 고른 시나리오만 실행한다. 전체는 --all, 특정 시나리오는 --scenario id(여러 번 가능).
// 기존 branch-input v1.0을 프로젝트로 바꾸려면 --convert (실행하지 않고 변환본만 저장).
const fs=require('node:fs'),path=require('node:path'),project=require('../extension/project-engine.js');
const usage='사용법: node scripts/run-project.cjs 프로젝트.json 결과.json [--all | --scenario id ...] [--estimate]\n       node scripts/run-project.cjs 기존입력.json 프로젝트.json --convert';
(async()=>{
  const args=process.argv.slice(2),[inputPath,outputPath]=args;
  if(!inputPath || !outputPath)throw new Error(usage);
  if(path.resolve(inputPath)===path.resolve(outputPath) || fs.existsSync(outputPath))throw new Error('새 결과 파일 경로를 지정하세요.');
  const raw=JSON.parse(fs.readFileSync(inputPath,'utf8'));
  if(args.includes('--convert')){fs.writeFileSync(outputPath,JSON.stringify(project.fromBranchInput(raw),null,2),{flag:'wx'});console.log(`변환 저장: ${outputPath}`);return;}
  const input=project.validate(raw);
  const picked=args.flatMap((a,i)=>a==='--scenario'?[args[i+1]]:[]);
  const scenarioIds=args.includes('--all')?input.scenarios.map(s=>s.id):picked.length?picked:input.selectedScenarioIds;
  const plan=project.estimate(input,{scenarioIds});
  console.log(`시나리오 ${plan.scenarios}개 · 선택 ${plan.choices}개 × ${plan.runs}회 × ${plan.rounds}라운드 · 역할극 호출 ${plan.rolePlayCalls}회 · 요약 호출 ${plan.summaryCalls}회 · ${plan.provider}`);
  if(args.includes('--estimate'))return;
  const result=await project.run(input,{scenarioIds,onProgress:p=>process.stderr.write(`${p.scenarioId}/${p.choiceId} ${p.calls}/${p.total}\n`)});
  fs.writeFileSync(outputPath,JSON.stringify(result,null,2),{flag:'wx'});
  console.log(`저장: ${outputPath} · ${result.status} · ${result.queue.map(q=>`${q.scenarioId}:${q.status}`).join(', ')}`);
  if(result.status!=='complete')process.exitCode=1;
})().catch(error=>{console.error(error.message);process.exitCode=1;});
