'use strict';
// E05-T03 플로차트 지도 CLI: 저장한 비교 결과를 위→아래 플로차트 SVG로 저장한다. Ollama·브라우저 없이 동작한다.
const fs=require('node:fs'),flow=require('../extension/map-flow.js');
const usage='사용법: node scripts/render-map-svg.cjs 결과.json 지도.svg [--choice id] [--status all|complete|incomplete] [--no-continuations] [--title 제목]';
const args=process.argv.slice(2),[file,out]=args,flag=name=>{const i=args.indexOf(`--${name}`);return i<0?undefined:args[i+1];};
if(!file||!out){console.error(usage);process.exit(2);}
const result=JSON.parse(fs.readFileSync(file,'utf8'));
const filters={choiceId:flag('choice')||'all',status:flag('status')||'all',continuations:!args.includes('--no-continuations')};
const lay=flow.layout(result,filters);
fs.writeFileSync(out,flow.toSVG(result,filters,{title:flag('title')||'WorldWeaver 분기 지도'}));
console.log(`저장: ${out} · ${lay.width}×${lay.height} · 실행 ${lay.counts.runs}개 · 라운드 상자 ${lay.counts.rounds}개 · 이어보기 ${lay.counts.continuations}개`);
