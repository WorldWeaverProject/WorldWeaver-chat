'use strict';
// E06 이어보기 CLI: 저장한 비교 결과의 완료 실행 끝에서 다음 선택을 이어서 실행한다.
const fs=require('node:fs'),path=require('node:path'),engine=require('../extension/branch-engine.js');
const usage='사용법: node scripts/run-continue.cjs 결과.json 새결과.json --run run_1 (--choice a | --from c1) --action "다음 행동" [--rounds 2]';
(async()=>{
  const args=process.argv.slice(2),[inputPath,outputPath]=args,flag=name=>{const i=args.indexOf(`--${name}`);return i<0?undefined:args[i+1];};
  if(!inputPath || !outputPath || !flag('run') || !flag('action') || (!flag('choice') && !flag('from')))throw new Error(usage);
  if(path.resolve(inputPath)===path.resolve(outputPath) || fs.existsSync(outputPath))throw new Error('새 결과 파일 경로를 지정하세요.');
  const result=JSON.parse(fs.readFileSync(inputPath,'utf8'));
  const parent={runId:flag('run'),choiceId:flag('choice'),continuationId:flag('from') || null};
  const next=await engine.continueRun(result,{parent,action:flag('action'),rounds:Number(flag('rounds') || 2)},{onProgress:p=>process.stderr.write(`이어보기 ${p.calls}/${p.total}\n`)});
  fs.writeFileSync(outputPath,JSON.stringify(next,null,2),{flag:'wx'});
  const added=next.continuations.at(-1);
  console.log(`저장: ${outputPath} · ${added.id} · ${added.batch.status}`);
  if(added.batch.status!=='complete')process.exitCode=1;
})().catch(error=>{console.error(error.message);process.exitCode=1;});
