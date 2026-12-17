'use strict';
// E04-T05 검증 보조: 실행 입력과 결과 기록을 대조하고(구조 검사), 서사 지표는 따로 출력한다. 사용법: node scripts/check-branch-result.cjs 입력.json 결과.json [--turns]
const fs=require('fs'),crypto=require('crypto'),B=require(require('node:path').join(__dirname,'../extension/branch-engine.js'));
const [inPath,outPath]=process.argv.slice(2);if(!inPath||!outPath)throw new Error('사용법: node scripts/check-branch-result.cjs 입력.json 결과.json [--turns]');const input=B.validate(JSON.parse(fs.readFileSync(inPath,'utf8')));const raw=fs.readFileSync(outPath);const r=B.validateResult(JSON.parse(raw));
const checks=[];const ok=(name,v)=>checks.push([name,!!v]);
ok('결과 입력 = 실행 입력',JSON.stringify(r.input)===JSON.stringify(input));
ok(`선택 ${input.choices.length}개·반복 ${input.story.runs}회`,r.branches.length===input.choices.length&&r.branches.every(b=>b.batch.runs.length===input.story.runs));
ok('모든 실행 complete',r.branches.every(b=>b.batch.runs.every(x=>x.status==='complete')));
ok('첫 턴 = 해당 선택',r.branches.every(b=>b.batch.runs.every(x=>x.turns[0].kind==='user-choice'&&x.turns[0].action===input.choices.find(c=>c.id===b.choiceId).action)));
ok('대응 시드 동일(선택 간)',JSON.stringify(r.branches[0].batch.runs.map(x=>x.seed))===JSON.stringify(r.branches[1].batch.runs.map(x=>x.seed)));
ok('반복 시드 서로 다름',r.branches.every(b=>new Set(b.batch.runs.map(x=>x.seed)).size===2));
ok('턴 ID 실행 안에서 유일',r.branches.every(b=>b.batch.runs.every(x=>new Set(x.turns.map(t=>t.id)).size===x.turns.length)));
ok('다른 선택 문장 미포함',r.branches.every(b=>input.choices.filter(c=>c.id!==b.choiceId).every(c=>!JSON.stringify(b.batch.runs).includes(c.action))));
ok('승인 사건은 해당 선택에만',r.branches.every(b=>b.batch.runs.every(x=>x.events.every(e=>(input.eventRules||[]).find(rule=>rule.id===e.ruleId).choiceId===b.choiceId))));
ok(`공급자 ${input.story.provider.kind}${input.story.provider.model?' '+input.story.provider.model:''}`,r.input.story.provider.kind===input.story.provider.kind&&(input.story.provider.kind==='mock'||r.branches.every(b=>['strict-closed-world','model-review-with-bounded-fallback'].includes(b.batch.generation.groundingPolicy))));
ok('큐 전부 complete',(r.queue||[]).length===input.choices.length&&r.queue.every(q=>q.status==='complete'));
const quality=r.branches.map(b=>({choice:b.choiceId,runs:b.batch.runs.map(x=>{const ai=x.turns.filter(t=>t.kind!=='user-choice');return {id:x.id,seed:x.seed,turns:x.turns.length,ai:ai.length,uniqSay:new Set(ai.map(t=>t.say)).size,uniqAction:new Set(ai.map(t=>t.action)).size,repair:ai.filter(t=>t.dialogue?.responseOrigin==='bounded-diversity-repair').length,rejected:x.rejectedDrafts.length,events:x.events.length};})}));
const sameAcrossRepeats=r.branches.map(b=>JSON.stringify(b.batch.runs[0].turns.map(t=>t.say))===JSON.stringify(b.batch.runs[1].turns.map(t=>t.say)));
console.log(JSON.stringify({sha256:crypto.createHash('sha256').update(raw).digest('hex'),bytes:raw.length,checks,quality,sameAcrossRepeats,started:r.startedAt,completed:r.completedAt},null,1));
if(process.argv.includes('--turns'))for(const b of r.branches)for(const x of b.batch.runs){console.log('==',b.choiceId,x.id,x.seed);for(const t of x.turns)console.log(' ',t.round,t.name,'|',t.say,'|',t.action);}
if(checks.some(c=>!c[1]))process.exitCode=1;
