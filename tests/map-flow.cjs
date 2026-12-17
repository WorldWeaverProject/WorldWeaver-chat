'use strict';
// E05-T03 플로차트 지도: 배치(노드·간선 수, 겹침 없음, 이어보기 점선), SVG 문자열, 화면 연결(상자 클릭·Enter → 정확한 실행/턴, 보기 전환, 필터, SVG 저장) (DOM 대역, 실제 HTML 스크립트 순서)
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const B=require('../extension/branch-engine.js'),M=require('../extension/map-engine.js'),F=require('../extension/map-flow.js');
class Element{constructor(tag){this.tag=tag;this.value='';this.children=[];this.disabled=false;this.handlers={};this.attrs={};this.hidden=false;this.checked=false;}
  append(...c){this.children.push(...c);}replaceChildren(...c){this.children=[...c];}addEventListener(n,f){this.handlers[n]=f;}setAttribute(n,v){this.attrs[n]=v;}querySelector(){return null;}focus(){}scrollIntoView(){}click(){return this.handlers.click?.();}}
const html=fs.readFileSync(require.resolve('../extension/branch.html'),'utf8');
assert.ok(html.indexOf('map-engine.js')<html.indexOf('map-flow.js') && html.indexOf('map-flow.js')<html.indexOf('branch.js"'),'스크립트 순서: map-engine → map-flow → branch');
assert.ok(!/<script[^>]+src="https?:/.test(html),'원격 스크립트 없음');
const flowSrc=fs.readFileSync(require.resolve('../extension/map-flow.js'),'utf8');assert.ok(!/\beval\(|new Function/.test(flowSrc),'eval 없음(MV3 CSP)');
const elements=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new Element()]));
elements.get('map-choice').value='all';elements.get('map-status').value='all';elements.get('map-continuations').checked=true;elements.get('map-view').value='flow';
const blobs=[],context={AbortController,AbortSignal,Blob,setTimeout:fn=>fn(),clearTimeout,structuredClone,URL:{createObjectURL:b=>{blobs.push(b);return 'blob:x';},revokeObjectURL(){}},window:{addEventListener(){}},
  document:{getElementById:id=>elements.get(id),createElement:tag=>new Element(tag),querySelectorAll:()=>[...elements.values()]}};
vm.createContext(context);
for(const m of html.matchAll(/<script src="([^"]+)"/g))vm.runInContext(fs.readFileSync(require.resolve('../extension/'+m[1]),'utf8'),context,{filename:m[1]});
const $=id=>elements.get(id);
const text=el=>[el.textContent||'',...el.children.map(text)].join(' ');
const all=(el,fn,out=[])=>{if(fn(el))out.push(el);for(const c of el.children)all(c,fn,out);return out;};
const overlap=(a,b)=>a.x<b.x+b.w && b.x<a.x+a.w && a.y<b.y+b.h && b.y<a.y+a.h;
(async()=>{
  // 완료(요약·승인 사건 포함)·실패 실행과 이어보기 하나가 있는 결과
  const input=structuredClone(require('../examples/branch-approved-events.json'));input.story.provider={kind:'ollama',model:'qwen3:8b'};
  let n=0;const raw=await B.run(input,{generate:async()=>{if(++n>3)throw new Error('offline');return {say:`대사 ${n}`,action:`행동 ${n}`};}});
  const summarized=(await M.summarize(raw,{choiceId:'honest',continuationId:null,runId:'run_1'},{generate:async()=>({title:'고백 장면',text:'방문자가 고백을 시도했다.',evidenceTurnIds:['r1_t1']})})).result;
  const result=await B.continueRun(summarized,{parent:{choiceId:'honest',runId:'run_1'},action:'편지를 보여준다.',rounds:1},{generate:async()=>({say:'네',action:'고개를 끄덕인다.'})});

  // 1) 배치
  const lay=F.layout(result,{});
  const kinds=k=>lay.nodes.filter(x=>x.kind===k).length;
  assert.equal(kinds('start'),1);assert.equal(kinds('choice'),result.input.choices.length);
  assert.equal(kinds('run'),3,'반복 실행 2개 + 이어보기 실행 1개');
  const rounds=new Set();for(const b of result.branches)for(const r of b.batch.runs)for(const t of r.turns)rounds.add(`${b.choiceId}/${r.id}/${t.round}`);
  for(const c of result.continuations)for(const r of c.batch.runs)for(const t of r.turns)rounds.add(`${c.id}/${r.id}/${t.round}`);
  assert.equal(kinds('round'),rounds.size,'라운드마다 상자 하나');
  assert.equal(kinds('event'),result.branches.flatMap(b=>b.batch.runs.flatMap(r=>r.events||[])).length,'승인 사건 상자');
  assert.equal(kinds('run-end'),2);assert.equal(kinds('incomplete'),1,'실패는 미완결 상자');
  assert.ok(lay.nodes.filter(x=>x.kind==='incomplete').every(x=>/미완결/.test(x.title) && !/결말입니다|결말$/.test(x.title)),'실패를 결말로 표시하지 않음');
  assert.ok(lay.nodes.filter(x=>x.kind==='run-end').every(x=>/결말 판정 아님/.test(x.body)));
  assert.equal(lay.edges.length,lay.nodes.length-1,'트리: 간선 = 노드 - 1');
  for(let i=0;i<lay.nodes.length;i++)for(let j=i+1;j<lay.nodes.length;j++)assert.ok(!overlap(lay.nodes[i],lay.nodes[j]),`겹침 ${lay.nodes[i].id} / ${lay.nodes[j].id}`);
  for(const x of lay.nodes){assert.ok(x.x>=0 && x.y>=0 && x.x+x.w<=lay.width && x.y+x.h<=lay.height,'캔버스 안');}
  const cont=lay.edges.filter(e=>e.kind==='continuation');assert.equal(cont.length,1);assert.match(cont[0].label,/편지를 보여준다/);
  const parentRound=lay.nodes.find(x=>x.id===cont[0].from);assert.equal(parentRound.kind,'round','이어보기는 부모 실행의 마지막 라운드 상자에서 갈라짐');
  assert.ok(parentRound.turns.some(t=>t.id===result.continuations[0].parent.lastTurnId));
  const childRun=lay.nodes.find(x=>x.id===cont[0].to);assert.equal(childRun.kind,'run');assert.ok(childRun.x>parentRound.x,'이어보기 가지는 옆 열');
  for(const e of lay.edges.filter(e=>e.kind==='sequence')){const a=lay.nodes.find(x=>x.id===e.from),b=lay.nodes.find(x=>x.id===e.to);assert.ok(b.y>a.y,'연속은 위→아래');}
  assert.ok(lay.nodes.find(x=>x.kind==='run' && x.ref.runId==='run_1' && x.ref.choiceId==='honest' && !x.ref.continuationId).body.includes('요약(확정 아님): 고백 장면'));
  // 2) SVG 문자열
  const svg=F.toSVG(result,{});
  assert.match(svg,/^<\?xml[^>]+>\n<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
  assert.equal((svg.match(/data-node=/g)||[]).length,lay.nodes.length);
  assert.equal((svg.match(/data-edge="continuation"/g)||[]).length,1);assert.match(svg,/data-edge="continuation"[^>]*|stroke-dasharray="7 4"/);
  assert.ok(/stroke-dasharray="7 4"[^>]*data-edge="continuation"/.test(svg),'이어보기 간선은 점선');
  assert.ok(!/<script/i.test(svg));
  assert.equal(F.toString({tag:'text',attrs:{'aria-label':'"a" & <b>'},children:[],text:'<b>"따옴표" & 꺾쇠</b>'}),'<text aria-label="&quot;a&quot; &amp; &lt;b&gt;">&lt;b&gt;&quot;따옴표&quot; &amp; 꺾쇠&lt;/b&gt;</text>','텍스트 이스케이프');
  // 필터: 숨긴 실행은 그리지 않음
  const onlyDone=F.layout(result,{status:'complete'});assert.equal(onlyDone.nodes.filter(x=>x.kind==='incomplete').length,0);
  const noCont=F.layout(result,{continuations:false});assert.equal(noCont.edges.filter(e=>e.kind==='continuation').length,0);assert.equal(noCont.nodes.filter(x=>x.kind==='run').length,2);
  const onlyWait=F.layout(result,{choiceId:'wait'});assert.equal(onlyWait.nodes.filter(x=>x.kind==='choice').length,1);

  // 3) 화면: 기본은 플로차트, 목록은 숨김
  await $('file').handlers.change({target:{files:[{size:1000,text:async()=>JSON.stringify(result)}],value:'x'}});
  assert.equal($('map-flow').hidden,false);assert.equal($('map').hidden,true);assert.equal($('map-flow').children.length,1);
  const groups=all($('map-flow'),e=>e.attrs&&e.attrs['data-node']);
  assert.equal(groups.length,lay.nodes.length);
  assert.ok(groups.filter(g=>g.attrs['data-kind']!=='start').every(g=>g.attrs.role==='button' && g.attrs.tabindex==='0' && g.attrs['aria-label'] && g.handlers.click && g.handlers.keydown),'상자는 초점·Enter·aria-label');
  // 클릭 → 정확한 실행/턴
  const lastRound=groups.find(g=>g.attrs['data-node']===parentRound.id);lastRound.click();
  assert.match(text($('detail')),/선택 honest · run_1 · seed 7 · complete/);assert.match(text($('detail')),new RegExp(`선택한 턴 ${parentRound.turns[0].id}`));
  assert.equal(all($('detail'),e=>e.attrs['data-selected']==='true').length,1);
  // Enter → 이어보기 실행 상세
  let prevented=false;groups.find(g=>g.attrs['data-node']===childRun.id).handlers.keydown({key:'Enter',preventDefault(){prevented=true;}});
  assert.ok(prevented);assert.match(text($('detail')),/이어보기 c1: 편지를 보여준다/);assert.match(text($('detail')),/부모: 선택 HONEST · run_1의 마지막 턴/);
  // 실패 실행의 미완결 상자 → 실패 상세
  groups.find(g=>g.attrs['data-kind']==='incomplete').click();assert.match(text($('detail')),/선택 wait · run_1 · seed 7 · failed/);assert.match(text($('detail')),/미완결/);
  // 필터가 플로차트에도 적용
  $('map-status').value='complete';$('map-status').handlers.change();
  assert.equal(all($('map-flow'),e=>e.attrs&&e.attrs['data-kind']==='incomplete').length,0);
  $('map-status').value='all';$('map-status').handlers.change();
  // 목록 보기로 전환해도 기존 목록·이어보기 버튼 유지
  $('map-view').value='list';$('map-view').handlers.change();
  assert.equal($('map-flow').hidden,true);assert.equal($('map').hidden,false);assert.ok(all($('map'),e=>e.className==='continue').length>=1);
  // SVG 저장
  assert.equal($('map-svg-save').disabled,false);
  blobs.length=0;$('map-svg-save').click();assert.equal(blobs.length,1);assert.equal(blobs[0].type,'image/svg+xml');
  const saved=await blobs[0].text();assert.match(saved,/<svg xmlns/);assert.equal((saved.match(/data-node=/g)||[]).length,lay.nodes.length);
  // 데모 파일도 배치·겹침 검사 통과
  const demo=F.layout(require('../examples/demo/after.json'),{});
  for(let i=0;i<demo.nodes.length;i++)for(let j=i+1;j<demo.nodes.length;j++)assert.ok(!overlap(demo.nodes[i],demo.nodes[j]));
  assert.equal(demo.counts.runs,4);assert.equal(demo.counts.rounds,12);
  console.log(`PASS: 플로차트 배치(노드 ${lay.nodes.length}·간선 ${lay.edges.length}, 겹침 없음, 이어보기 점선)·SVG 이스케이프·필터·상자 클릭/Enter→정확한 실행·턴·목록 보기 전환·SVG 저장 (DOM 대역)`);
})().catch(e=>{console.error(e);process.exitCode=1;});
