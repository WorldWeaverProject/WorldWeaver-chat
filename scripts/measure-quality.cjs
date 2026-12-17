'use strict';
// 이야기 품질 지표: node scripts/measure-quality.cjs 결과.json [--md 이름] [--turns]
// 구조 검사는 check-branch-result.cjs가 맡는다. 여기서는 다양성·반복·대체 횟수만 센다(재미를 채점하지 않는다).
const fs=require('node:fs');
const [file]=process.argv.slice(2);
if(!file)throw new Error('사용법: node scripts/measure-quality.cjs 결과.json [--md 이름] [--turns]');
const r=JSON.parse(fs.readFileSync(file,'utf8'));
const ai=run=>run.turns.filter(t=>t.kind!=='user-choice');
const branches=r.branches.map(b=>{
  const runs=b.batch.runs,turns=runs.flatMap(ai);
  const pairs=runs.length>1?Math.min(...runs.map(x=>ai(x).length)):0;
  let identical=0;for(let i=0;i<pairs;i++)if(runs.every(x=>ai(x)[i].say===ai(runs[0])[i].say))identical++;
  return {choice:b.choiceId,status:runs.map(x=>x.status).join('/'),ai:turns.length,
    uniqSay:new Set(turns.map(t=>t.say)).size,uniqAction:new Set(turns.map(t=>t.action)).size,
    identicalAcrossSeeds:`${identical}/${pairs}`,
    repair:turns.filter(t=>t.dialogue?.responseOrigin==='bounded-diversity-repair').length,
    fallback:turns.filter(t=>t.dialogue?.responseOrigin==='bounded-fallback').length,
    rejected:runs.reduce((n,x)=>n+x.rejectedDrafts.length,0),
    events:runs.reduce((n,x)=>n+x.events.length,0),
    says:new Set(turns.map(t=>t.say))};
});
const overlap=branches.length>1?[...branches[0].says].filter(s=>branches.slice(1).every(b=>b.says.has(s))).length:0;
const out={file,policy:r.branches[0]?.batch.generation.dialoguePolicy,branches:branches.map(({says,...b})=>b),crossChoiceSharedSays:overlap,
  seconds:Math.round((new Date(r.completedAt)-new Date(r.startedAt))/1000)};
console.log(JSON.stringify(out,null,1));
const md=process.argv.indexOf('--md');
if(md>0)for(const b of out.branches)console.log(`| ${process.argv[md+1]} | ${b.choice} | ${b.status} | ${b.uniqSay}/${b.ai} | ${b.uniqAction}/${b.ai} | ${b.identicalAcrossSeeds} | ${b.repair} | ${b.fallback} | ${b.rejected} | ${overlap} |`);
if(process.argv.includes('--turns'))for(const b of r.branches)for(const x of b.batch.runs){console.log('==',b.choiceId,x.id,'seed',x.seed,x.status,x.error||'');for(const t of x.turns)console.log(' ',t.round,t.name,'|',t.say,'|',t.action,t.dialogue?.responseOrigin&&t.dialogue.responseOrigin!=='model'?`[${t.dialogue.responseOrigin}]`:'');}
