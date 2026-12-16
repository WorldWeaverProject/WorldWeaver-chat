'use strict';
const fs=require('node:fs'),path=require('node:path'),engine=require('../extension/branch-engine.js');
(async()=>{
  const [inputPath,outputPath]=process.argv.slice(2);
  if(!inputPath || !outputPath)throw new Error('사용법: node scripts/run-branch.cjs 입력.json 결과.json');
  if(path.resolve(inputPath)===path.resolve(outputPath) || fs.existsSync(outputPath))throw new Error('새 결과 파일 경로를 지정하세요.');
  const input=engine.validate(JSON.parse(fs.readFileSync(inputPath,'utf8')));
  const result=await engine.run(input,{onProgress:p=>process.stderr.write(`${p.choiceId} ${p.calls}/${p.total}\n`)});
  fs.writeFileSync(outputPath,JSON.stringify(result,null,2),{flag:'wx'});
  console.log(`저장: ${outputPath} · ${result.status}`);
  if(result.status!=='complete')process.exitCode=1;
})().catch(error=>{console.error(error.message);process.exitCode=1;});
