'use strict';
const el = id => document.getElementById(id);
let storyInput = null, result = null, controller = null;
let choiceIds = ['a','b','c'], eventSeq = 0;
const eventRows = new Map();
function node(tag, text) {const item = document.createElement(tag); if (text !== undefined) item.textContent = text; return item;}
function refreshDependencies() {
  for (const row of eventRows.values()) {
    row.dependencies.replaceChildren();
    for (const other of eventRows.values()) {
      if(other.id === row.id) continue;
      const option=node('option',other.fact.value || '내용을 입력하지 않은 사건');option.value=other.id;option.selected=row.requires.includes(other.id);row.dependencies.append(option);
    }
  }
}
function addEventRule(rule = {}) {
  if(eventRows.size >= 24) throw new Error('승인 사건은 최대 24개입니다.');
  let id=rule.id; if(!id) do{id=`approved_${++eventSeq}`;}while(eventRows.has(id));
  const field=node('fieldset'),legend=node('legend','승인할 사건'),choice=node('select'),round=node('input'),fact=node('textarea'),dependencies=node('select');
  ['a','b','c'].forEach((key,index)=>{const option=node('option',`선택 ${key.toUpperCase()}`);option.value=choiceIds[index];choice.append(option);});
  choice.value=rule.choiceId || choiceIds[0];round.type='number';round.min='1';round.max=String(storyInput?.rounds || 8);round.value=String(rule.afterRound || 1);
  fact.rows=3;fact.maxLength=1200;fact.value=rule.fact || '';dependencies.multiple=true;
  const row={id,choice,round,fact,dependencies,requires:rule.requires || []};eventRows.set(id,row);
  for(const [caption,control,key] of [['연결할 선택',choice,'choice'],['몇 라운드를 마친 뒤 적용할까요?',round,'round'],['확정할 사건·결과',fact,'fact'],['먼저 일어나야 하는 사건 (없으면 선택하지 않음)',dependencies,'requires']]) {
    const label=node('label',caption);control.id=`${id}_${key}`;label.htmlFor=control.id;field.append(label,control);
  }
  const remove=node('button','이 사건 제외');remove.type='button';remove.addEventListener('click',()=>{field.remove();eventRows.delete(id);for(const item of eventRows.values())item.requires=item.requires.filter(value=>value!==id);refreshDependencies();});
  fact.addEventListener('change',refreshDependencies);
  dependencies.addEventListener('change',()=>{row.requires=[...dependencies.selectedOptions].map(option=>option.value);});
  field.append(remove);el('event-rules').append(field);refreshDependencies();
}
function input() {
  if (!storyInput) throw new Error('실행 입력을 먼저 불러오세요.');
  return WWBranch.validate({format:'worldweaver.branch-input',version:'1.0',story:storyInput,
    choices:['a','b','c'].map((key,index)=>({key,id:choiceIds[index]})).filter(item => item.key !== 'c' || el('choice-c').value.trim()).map(item => ({id:item.id,action:el(`choice-${item.key}`).value,privateIntent:el(`private-${item.key}`).value})),
    eventRules:[...eventRows.values()].map(row=>({id:row.id,choiceId:row.choice.value,afterRound:Number(row.round.value),fact:row.fact.value,requires:[...row.requires]}))});
}
function save(value, filename) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));
  const a = node('a'); a.href=url; a.download=filename; a.click(); setTimeout(() => URL.revokeObjectURL(url),1000);
}
// 자유 대화는 턴마다 검수 호출 1회가 더 든다(거절되면 재작성·재검수로 더 늘 수 있음).
function dialogueNote(calls) { return storyInput?.dialogue === 'free' && storyInput.provider.kind !== 'mock' ? ` · 자유 대화 검수 호출 ${calls}회 이상 추가` : ''; }
function estimate() {
  if (!storyInput) return;
  if (globalThis.WWProjectEstimate?.()) return;
  const count = el('choice-c').value.trim() ? 3 : 2;
  const slots = count * storyInput.runs * storyInput.rounds * (storyInput.plot.characters.length+1);
  const calls = slots - count * storyInput.runs;
  const summaries = el('summaries-enabled')?.checked ? count * storyInput.runs : 0;
  el('estimate').textContent=`선택 ${count}개 × ${storyInput.runs}회 × ${storyInput.rounds}라운드 · ${storyInput.provider.kind} / ${storyInput.provider.model || '연결 점검'} · 역할극 호출 ${calls}회(첫 행동 고정 제외) · 요약 호출 ${summaries}회${storyInput.provider.kind === 'mock' ? ' (Mock 실제 호출 0회)' : ''}${dialogueNote(calls)}`;
}
function showRun(branch, run, targetId) {
  const detail=el('detail'); detail.replaceChildren();
  const title=branch.continuation ? `이어보기 ${branch.continuation.id}: ${branch.continuation.choice.action}` : result.input.choices.find(c=>c.id===branch.choiceId).action;
  const choiceId=branch.continuation ? branch.continuation.parent.choiceId : branch.choiceId, provider=result.input.story.provider;
  // E05-T04: 상세에는 정확한 실행·턴과 함께 모델·시드·선택·미완결 여부를 보여 준다.
  detail.append(node('h2',title),node('p',`${globalThis.WWActiveScenarioLabel?.() || ''}선택 ${choiceId} · ${run.id} · seed ${run.seed} · ${run.status} · ${provider.kind}${provider.model ? ` / ${provider.model}` : ''}${targetId ? ` · 선택한 턴 ${targetId}` : ''}`));
  if(run.status!=='complete') detail.append(node('p',`${WWMap.END[run.status]}: 이 실행은 끝까지 진행되지 않았습니다. 아래 기록은 중단 전까지 채택한 턴이며 결말이 아닙니다.`));
  const summary=summaryFor({choiceId,continuationId:branch.continuation?.id || null,runId:run.id});
  if(summary) detail.append(node('p',`모델 요약(확정 아님) · ${summary.title}: ${summary.text} · 근거 ${summary.evidenceTurnIds.join(', ')}`));
  if(branch.continuation) {
    const p=branch.continuation.parent;
    detail.append(node('p',`부모: ${p.continuationId ? `이어보기 ${p.continuationId}` : `선택 ${p.choiceId.toUpperCase()}`} · ${p.runId}의 마지막 턴(${p.lastTurnId}) 뒤에서 시작 · 앞선 기록 ${p.turnCount}턴을 문맥으로 사용`));
  }
  if(run.error) detail.append(node('p',run.error));
  if(run.rejectedDrafts?.length) {
    const rejected=node('details'); rejected.append(node('summary',`설정 검증에서 제외된 응답 ${run.rejectedDrafts.length}개 · 이야기 기록에 미반영`));
    for(const draft of run.rejectedDrafts) rejected.append(node('p',`${draft.actorId} · ${draft.review.issues.join(' / ')}`));
    detail.append(rejected);
  }
  for(const turn of run.turns) {
    const block=node('article');
    block.append(node('h3',`${turn.round}라운드 · ${turn.name}`),node('p',turn.say),node('p',turn.action),node('small',`${turn.id} · ${turn.kind === 'user-choice' ? '사용자가 지정한 첫 선택' : 'AI 역할극 / 행동 성공 미판정'}`));
    if(turn.dialogue?.responseOrigin==='bounded-diversity-repair') block.append(node('small','반복 완화: 허용된 대화 제안 중 중복 없는 응답으로 교체 · 자유 생성 아님'));
    if(turn.dialogue?.responseOrigin==='bounded-fallback') block.append(node('small','모델 검수에서 두 번 거절되어 허용된 대화 제안으로 대체 · 자유 생성 아님'));
    if(turn.qualityRetry) block.append(node('small','동일 응답 감지로 1회 재요청함'));
    if(turn.grounding) block.append(node('small',`설정 근거 검사 · ${turn.grounding.method === 'grounded-dialogue-options' ? '선택 근거 대화 규칙' : turn.grounding.method === 'strict-closed-world' ? '엄격 표현 규칙' : '모델 검수(보장 아님 · 확정 사실로 쓰지 않음)'} · ${turn.grounding.evidence.map(e=>e.sourceId).join(', ')}`));
    for(const warning of turn.qualityWarnings || []) block.append(node('p',warning));
    for(const event of run.events || []) if(event.afterTurnId === turn.id) block.append(node('h4','작성자 승인 사건'),node('p',event.fact),node('small',`${event.id} · ${event.round}라운드 종료 후 규칙 적용 · AI 추론 결과 아님`));
    detail.append(block);
    if(turn.id===targetId) block.setAttribute('data-selected','true');
  }
  detail.focus();
  const selected=detail.querySelector('[data-selected]'); if(selected) selected.scrollIntoView({block:'nearest'});
}
// E06-T03: 완료된 실행 끝에서 다음 선택을 넣어 이어보기. 자식 가지는 부모 실행 아래에 들여 쓴다.
function childrenOf(choiceId, continuationId, runId) {
  return (result.continuations || []).filter(c=>c.parent.runId===runId && c.parent.continuationId===continuationId && (continuationId || c.parent.choiceId===choiceId));
}
function continueForm(container, parent) {
  if(container.querySelector('.continue-form')) return;
  const form=node('fieldset'),legend=node('legend','이 실행의 끝에서 이어보기'),action=node('textarea'),rounds=node('input'),go=node('button','이어서 실행'),cancel=node('button','닫기');
  form.className='continue-form';action.rows=2;action.maxLength=1600;action.placeholder='다음에 플레이어가 할 행동 (예: 숨겨 둔 편지를 꺼내 보여준다)';
  action.id=`continue_${parent.continuationId || parent.choiceId}_${parent.runId}_action`;rounds.id=`${action.id}_rounds`;
  rounds.type='number';rounds.min='1';rounds.max='8';rounds.value='2';go.type='button';cancel.type='button';
  const actionLabel=node('label','다음 선택');actionLabel.htmlFor=action.id;const roundsLabel=node('label','추가 라운드');roundsLabel.htmlFor=rounds.id;
  cancel.addEventListener('click',()=>form.remove());
  go.addEventListener('click',()=>runContinuation(parent,action.value,Number(rounds.value)));
  form.append(legend,actionLabel,action,roundsLabel,rounds,go,cancel);container.append(form);action.focus();
}
async function runContinuation(parent, action, rounds) {
  if(controller || !result) return;
  controller=new AbortController();
  const controls=[...document.querySelectorAll('input,textarea,button,select')].filter(control=>control!==el('stop'));
  const disabled=controls.map(control=>control.disabled); controls.forEach(control=>{control.disabled=true;}); el('stop').disabled=false;
  el('status').textContent='이어보기 실행 중…';
  try{
    result=await WWBranch.continueRun(result,{parent,action,rounds,runs:1},{signal:controller.signal,onProgress:p=>{el('status').textContent=`이어보기 · ${p.calls}/${p.total}행동 기록`;}});
    globalThis.WWOnBranchResult?.(result);
    const added=result.continuations.at(-1);
    render(); el('status').textContent=`이어보기 ${added.id} · ${added.batch.status} · 부모 기록 ${added.parent.turnCount}턴 뒤에서 진행했습니다.`;
  }catch(error){el('status').textContent=`이어보기 실패: ${error.message}`;}
  finally{controls.forEach((control,i)=>{if(control.isConnected!==false)control.disabled=disabled[i];});el('stop').disabled=true;el('save-result').disabled=!result;controller=null;}
}
function summaryFor(ref){return (result?.summaries || []).find(s=>s.runRef.choiceId===ref.choiceId && (s.runRef.continuationId || null)===(ref.continuationId || null) && s.runRef.runId===ref.runId);}
function mapFilters(){return {choiceId:el('map-choice')?.value || 'all',status:el('map-status')?.value || 'all',continuations:el('map-continuations') ? el('map-continuations').checked!==false : true};}
function runVisible(run){const f=mapFilters();return f.status==='all' || (f.status==='complete') === (run.status==='complete');}
// E05-T02: 실행 하나를 모델로 요약한다. 실패하면 원문 지도는 그대로 두고 이유만 표시한다.
async function summarizeRun(ref){
  if(controller || !result) return;
  controller=new AbortController();el('status').textContent=`요약 중 · ${ref.choiceId} ${ref.continuationId || ''} ${ref.runId}`;
  try{const done=await WWMap.summarize(result,ref,{signal:controller.signal});
    if(done.summary){result=done.result;globalThis.WWOnBranchResult?.(result);render();el('status').textContent=`요약을 추가했습니다 · 모델 요약이며 확정 상태가 아닙니다.`;}
    else el('status').textContent=done.error;}
  catch(error){el('status').textContent=`요약 중단: ${error.message}`;}
  finally{controller=null;}
}
function renderRun(container, owner, run, choiceId, continuationId) {
  if(!runVisible(run)) return;
  container.append(node('h4',`${run.id} · ${run.status}`),node('small',`seed ${run.seed}`));
  const ref={choiceId,continuationId,runId:run.id},summary=summaryFor(ref);
  if(summary){
    const box=node('div');box.className='summary';box.append(node('p',`모델 요약(확정 아님) · ${summary.title}: ${summary.text}`));
    for(const turnId of summary.evidenceTurnIds){const go=node('button',`근거 ${turnId}`);go.type='button';go.addEventListener('click',()=>showRun(owner,run,turnId));box.append(go);}
    container.append(box);
  } else if(run.turns.length && result.input.story.provider.kind==='ollama') {
    const make=node('button','이 실행 장면 요약 만들기 (모델 요약)');make.type='button';make.addEventListener('click',()=>summarizeRun(ref));container.append(make);
  }
  const fold=node('details');fold.open=true;fold.append(node('summary',`턴 ${run.turns.length}개 · 접기/펼치기`));
  const list=node('ul');
  if(!run.turns.length) container.append(node('p',run.error || '생성된 기록 없음'));
  for(const turn of run.turns) {
    const li=node('li'),button=node('button',`${turn.qualityWarnings?.length ? '⚠ ' : ''}${turn.round} · ${turn.name}: ${turn.action}`);
    button.addEventListener('click',()=>showRun(owner,run,turn.id)); li.append(button); list.append(li);
    for(const event of run.events || []) if(event.afterTurnId === turn.id) {
      const eventItem=node('li'),eventButton=node('button',`✓ 작성자 승인 사건: ${event.fact}`);
      eventButton.addEventListener('click',()=>showRun(owner,run,turn.id));eventItem.append(eventButton);list.append(eventItem);
    }
  }
  fold.append(list);container.append(fold);
  container.append(node('p',WWMap.END[run.status]));
  if(run.error) container.append(node('p',run.error));
  if(run.status==='complete') {
    const more=node('button','↳ 이 실행 끝에서 이어보기');more.type='button';more.className='continue';
    const slot=node('div');more.addEventListener('click',()=>continueForm(slot,{choiceId,continuationId,runId:run.id}));
    container.append(more,slot);
  }
  for(const child of mapFilters().continuations ? childrenOf(choiceId,continuationId,run.id) : []) {
    const section=node('section');section.className='branch continuation';
    section.append(node('h3',`↳ 이어보기 ${child.id}: ${child.choice.action}`));
    for(const childRun of child.batch.runs) renderRun(section,{continuation:child},childRun,choiceId,child.id);
    container.append(section);
  }
}
// E05-T03: 플로차트 지도. 상자를 누르면(Enter·Space 포함) 정확한 실행·턴 원문을 연다. 목록 보기는 그대로 유지한다.
function runOwner(ref){
  if(ref.continuationId){const c=(result.continuations || []).find(x=>x.id===ref.continuationId);return c ? {owner:{continuation:c},run:c.batch.runs.find(r=>r.id===ref.runId)} : null;}
  const b=result.branches.find(x=>x.choiceId===ref.choiceId);return b ? {owner:b,run:ref.runId ? b.batch.runs.find(r=>r.id===ref.runId) : b.batch.runs[0]} : null;
}
function openFlowNode(item){
  if(!item?.ref) return;
  const found=runOwner(item.ref); if(!found?.run) return;
  showRun(found.owner,found.run,item.ref.turnId || (item.kind==='run-end' || item.kind==='incomplete' ? found.run.turns.at(-1)?.id : undefined));
}
function mapView(){const view=el('map-view')?.value || 'flow';if(el('map-flow'))el('map-flow').hidden=view!=='flow';if(el('map'))el('map').hidden=view==='flow';}
function renderFlow(filters){
  const box=el('map-flow'); if(!box || typeof WWFlow==='undefined') return;
  box.replaceChildren();
  const lay=WWFlow.layout(result,filters),byId=new Map(lay.nodes.map(n=>[n.id,n]));
  const svg=WWFlow.toDOM(document,WWFlow.tree(lay),(item,id)=>{
    const info=byId.get(id); if(info.kind==='start') return;
    item.addEventListener('click',()=>openFlowNode(info));
    item.addEventListener('keydown',event=>{if(event.key==='Enter' || event.key===' '){event.preventDefault?.();openFlowNode(info);}});
  });
  box.append(svg);
}
function render() {
  el('map').replaceChildren(); el('detail').replaceChildren(); el('map-flow')?.replaceChildren(); mapView();
  if(el('map-svg-save')) el('map-svg-save').disabled=!result;
  if(el('map-count')) el('map-count').textContent='';
  if(!result) return;
  // E05-T03: 선택 필터 목록은 결과의 선택 ID로 만든다. 없는 값이면 전체로 되돌린다.
  const picker=el('map-choice');
  if(picker){const keep=picker.value;picker.replaceChildren();const all=node('option','전체');all.value='all';picker.append(all);
    for(const choice of result.input.choices){const option=node('option',`${choice.id} · ${choice.action.slice(0,30)}`);option.value=choice.id;picker.append(option);}
    picker.value=result.input.choices.some(c=>c.id===keep) ? keep : 'all';}
  const f=mapFilters(),graph=WWMap.filter(WWMap.build(result),f);
  if(el('map-count')) el('map-count').textContent=`${globalThis.WWActiveScenarioLabel?.() || ''}표시 중: 실행 ${graph.nodes.filter(n=>n.kind==='run').length}개 · 턴 ${graph.nodes.filter(n=>n.kind==='turn').length}개 · 대안 간선 ${graph.edges.filter(e=>e.kind==='alternative').length} · 이어보기 ${graph.edges.filter(e=>e.kind==='continuation').length}`;
  renderFlow(f);
  for(const choice of result.input.choices) {
    if(f.choiceId!=='all' && f.choiceId!==choice.id) continue;
    const section=node('section'); section.className='branch';
    section.append(node('h3',choice.action));
    const branch=result.branches.find(b=>b.choiceId===choice.id);
    if(!branch) {if(f.status==='complete') continue; const reason=result.queue?.find(q=>q.choiceId===choice.id)?.reason;section.append(node('p',`미실행${reason ? ` · ${reason}` : ''} · 결말 아님`)); el('map').append(section); continue;}
    for(const run of branch.batch.runs) renderRun(section,branch,run,choice.id,null);
    el('map').append(section);
  }
}
function loadBranchInput(raw, {keepProject = false} = {}){
    // E03: 분기 프로젝트 파일은 시나리오 편집기가 연다. 시나리오 하나를 고르면 그 실행 입력을 keepProject로 다시 불러온다.
    if(!keepProject && /^worldweaver\.project/.test(raw?.format || '') && globalThis.WWLoadProject) return globalThis.WWLoadProject(raw);
    // 모든 검증을 마친 뒤에만 현재 프로젝트를 바꾼다.
    let nextStory, nextResult=null, choices=[], rules=[];
    if(raw.format==='worldweaver.branch-result') {nextResult=WWBranch.validateResult(raw); nextStory=nextResult.input.story; choices=nextResult.input.choices;rules=nextResult.input.eventRules || [];}
    else if(raw.format==='worldweaver.branch-input') {const valid=WWBranch.validate(raw); nextStory=valid.story; choices=valid.choices;rules=valid.eventRules || [];}
    else nextStory=WWStory.validate(raw);
    storyInput=nextStory; result=nextResult;
    if(el('dialogue-mode')) el('dialogue-mode').value=storyInput.dialogue || 'bounded';
    choiceIds=['a','b','c'].map((id,index)=>choices[index]?.id || id);
    eventRows.clear();el('event-rules').replaceChildren();for(const rule of rules)addEventRule(rule);
    ['a','b','c'].forEach((id,index)=>{el(`choice-${id}`).value=choices[index]?.action || '';el(`private-${id}`).value=choices[index]?.privateIntent || '';});
    el('context').textContent=`${storyInput.plot.title} · 시작: ${storyInput.plot.opening}`;
    el('start').disabled=false; el('save-input').disabled=false; el('save-result').disabled=!result;el('add-event').disabled=false;
    render(); estimate(); el('status').textContent='불러왔습니다. 선택과 실행 조건을 확인하세요.';
    globalThis.WWClearChoicesReview?.();
    if(!keepProject) globalThis.WWLeaveProject?.();
}
el('file').addEventListener('change',async event=>{
  try {
    const file=event.target.files[0]; if(!file) return;
    if(file.size>5000000) throw new Error('파일은 5MB 이하여야 합니다.');
    const raw=JSON.parse(await file.text());
    loadBranchInput(raw);
  }catch(error){el('status').textContent=`불러오기 실패: ${error.message}`;}
  finally{event.target.value='';}
});
el('choice-c').addEventListener('input',estimate);
el('dialogue-mode')?.addEventListener('change',()=>{
  if(!storyInput) return;
  const {dialogue, ...rest}=storyInput; storyInput=el('dialogue-mode').value==='free' ? {...rest, dialogue:'free'} : rest;
  globalThis.WWProjectDialogueChanged?.(); estimate();
});
for(const id of ['map-choice','map-status','map-continuations']) el(id)?.addEventListener('change',render);
el('map-view')?.addEventListener('change',mapView);
el('map-svg-save')?.addEventListener('click',()=>{
  if(!result) return;
  const url=URL.createObjectURL(new Blob([WWFlow.toSVG(result,mapFilters())],{type:'image/svg+xml'})),a=document.createElement('a');
  a.href=url;a.download='worldweaver-map.svg';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
el('add-event').addEventListener('click',()=>{try{addEventRule();}catch(error){el('status').textContent=error.message;}});
el('start').addEventListener('click',async()=>{
  if(controller) return;
  let request; try{request=input();}catch(error){el('status').textContent=error.message;return;}
  controller=new AbortController();
  const controls=[...document.querySelectorAll('input,textarea,button,select')].filter(control=>control!==el('stop'));
  const disabled=controls.map(control=>control.disabled); controls.forEach(control=>{control.disabled=true;}); el('stop').disabled=false;
  el('status').textContent='실행 중…';
  try{
    const next=await WWBranch.run(request,{signal:controller.signal,onProgress:p=>{el('status').textContent=`선택 ${p.choiceId.toUpperCase()} · ${p.run}회 · ${p.calls}/${p.total}행동 기록 · 큐 ${queueText}`;},
      onQueue:q=>{queueText=queueSummary(q);}});
    result=next; globalThis.WWOnBranchResult?.(result); render(); el('status').textContent=`${result.status} · ${request.story.provider.kind} · ${queueSummary(result.queue)} · 결과는 가능한 전개 표본입니다.`;
    if(el('summaries-enabled')?.checked && request.story.provider.kind==='ollama') {
      // 이야기 기록을 저장한 뒤에 요약한다. 요약 실패는 기록을 바꾸지 않는다.
      const notes=[];
      for(const b of result.branches) for(const run of b.batch.runs) if(run.turns.length){
        if(controller.signal.aborted) break;
        const done=await WWMap.summarize(result,{choiceId:b.choiceId,continuationId:null,runId:run.id},{signal:controller.signal});
        if(done.summary) result=done.result; else notes.push(`${b.choiceId}/${run.id}: ${done.error}`);
      }
      globalThis.WWOnBranchResult?.(result); render();
      el('status').textContent=`${result.status} · 장면 요약 ${result.summaries?.length || 0}개(모델 요약, 확정 아님)${notes.length ? ` · 요약 실패 ${notes.join(' / ')}` : ''}`;
    }
  }catch(error){el('status').textContent=error.message;}
  finally{controls.forEach((control,i)=>{control.disabled=disabled[i];});el('stop').disabled=true;el('save-result').disabled=!result;controller=null;}
});
el('stop').addEventListener('click',()=>controller?.abort());
// E04-T02: 선택별 큐 상태를 사람이 읽는 말로 표시한다. 시작하지 않은 선택은 그 이유와 함께 보여 준다.
let queueText='';
function queueSummary(queue=[]){const label={waiting:'대기',running:'진행',complete:'완료',failed:'실패',cancelled:'취소'};
  return queue.map(q=>`${q.choiceId} ${label[q.status] || q.status}${q.reason ? `(${q.reason})` : ''}`).join(' · ');}
el('save-input').addEventListener('click',()=>{try{save(input(),'worldweaver-branch-input.json');}catch(error){el('status').textContent=error.message;}});
el('save-result').addEventListener('click',()=>{if(result)save(result,'worldweaver-branch-result.json');});
