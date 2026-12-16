'use strict';
// E05 지도 CLI: 저장한 비교 결과를 지도 노드·간선으로 바꿔 보여 준다. --summarize 새결과.json 이면 실행마다 장면 요약(모델)을 만들어 새 파일에 저장한다.
const fs=require('node:fs'),path=require('node:path'),map=require('../extension/map-engine.js');
const usage='사용법: node scripts/show-map.cjs 결과.json [--choice id] [--status all|complete|incomplete] [--no-continuations] [--summarize 새결과.json]';
(async()=>{
  const args=process.argv.slice(2),file=args[0],flag=name=>{const i=args.indexOf(`--${name}`);return i<0?undefined:args[i+1];};
  if(!file)throw new Error(usage);
  let result=JSON.parse(fs.readFileSync(file,'utf8'));
  const out=flag('summarize');
  if(out){
    if(path.resolve(out)===path.resolve(file) || fs.existsSync(out))throw new Error('새 결과 파일 경로를 지정하세요.');
    const graph=map.build(result);
    for(const node of graph.nodes.filter(n=>n.kind==='run')){
      const done=await map.summarize(result,node.ref);
      if(done.summary){result=done.result;console.log(`요약 ${done.summary.id}: ${done.summary.title} — ${done.summary.text} [근거 ${done.summary.evidenceTurnIds.join(', ')}]`);}
      else console.log(`요약 없음 ${node.id}: ${done.error}`);
    }
    fs.writeFileSync(out,JSON.stringify(result,null,2),{flag:'wx'});console.log(`저장: ${out}`);
  }
  const graph=map.filter(map.build(result),{choiceId:flag('choice')||'all',status:flag('status')||'all',continuations:!args.includes('--no-continuations')});
  const children=new Map();for(const e of graph.edges){if(!children.has(e.from))children.set(e.from,[]);children.get(e.from).push(e);}
  const byId=new Map(graph.nodes.map(n=>[n.id,n]));
  const mark={alternative:'├─대안',sequence:'│ ',continuation:'↳이어보기'};
  const walk=(id,depth)=>{for(const e of children.get(id)||[]){const n=byId.get(e.to);const extra=n.kind==='run'?` [${n.status} · seed ${n.seed}]`:n.kind==='incomplete'?` ${n.error||''}`:'';
    console.log(`${'  '.repeat(depth)}${mark[e.kind]} ${n.kind} ${n.id} · ${n.label.slice(0,70)}${extra}`);walk(e.to,e.kind==='sequence'?depth:depth+1);}};
  console.log(`root · ${byId.get('root').label.slice(0,70)}`);walk('root',0);
  console.log(`노드 ${graph.nodes.length} · 간선 ${graph.edges.length} (대안 ${graph.edges.filter(e=>e.kind==='alternative').length} · 연속 ${graph.edges.filter(e=>e.kind==='sequence').length} · 이어보기 ${graph.edges.filter(e=>e.kind==='continuation').length})`);
})().catch(error=>{console.error(error.message);process.exitCode=1;});
