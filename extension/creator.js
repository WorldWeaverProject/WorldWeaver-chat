"use strict";
const $ = id => document.getElementById(id);
let captureSource = null;
let plotRevision = 0;
let draftReady = false;
let characterSeq = 0;
let controller = null;
let batch = null;
const rowData = new Map();
function addCharacter(character = {}) {
  if (rowData.size >= 3) throw new Error('현재 주요 캐릭터는 3명까지 지원합니다.');
  let key; do { key = `row_${++characterSeq}`; } while (rowData.has(key) || [...rowData.values()].some(c=>c.id===key));
  const section = document.createElement('fieldset');
  const legend = document.createElement('legend'); legend.textContent = '캐릭터 설정'; section.append(legend);
  const name = document.createElement('input'); name.value = character.name || ''; name.maxLength = 100;
  const description = document.createElement('textarea'); description.value = character.description || ''; description.rows = 4; description.maxLength = 6000;
  name.id = `${key}_name`; description.id = `${key}_description`;
  const nameLabel = document.createElement('label'); nameLabel.htmlFor = name.id; nameLabel.textContent = '이름';
  const descLabel = document.createElement('label'); descLabel.htmlFor = description.id; descLabel.textContent = '성격·동기·자신만 아는 사실';
  const remove = document.createElement('button'); remove.textContent = '이 캐릭터 제외'; remove.type = 'button';
  remove.addEventListener('click', () => { section.remove(); const id=rowData.get(key)?.id;rowData.delete(key);if(captureSource?.fieldSources && id)delete captureSource.fieldSources[`characters.${id}`];saveDraft(); });
  section.append(nameLabel, name, descLabel, description, remove); $('characters').append(section);
  rowData.set(key, { id: character.id || key, name, description });
  name.addEventListener('input',saveDraft);description.addEventListener('input',saveDraft);
  return rowData.get(key);
}
function readInput() {
  return WWStory.validate({ format: 'worldweaver.story-input', version: '1.0', source: captureSource,
    plot: { title: $('title').value, premise: $('premise').value, narrator: $('narrator').value, opening: $('opening').value,
      characters: [...rowData.values()].map(c => ({ id: c.id, name: c.name.value, description: c.description.value })) },
    player: { role: $('player-role').value, goal: $('player-goal').value, style: $('style').value },
    runs: Number($('runs').value), rounds: Number($('rounds').value), seed: Number($('seed').value),
    ...($('dialogue')?.value === 'free' ? { dialogue: 'free' } : {}),
    provider: { kind: $('provider').value, model: $('model').value } });
}
function setPlot(plot) {
  if (plot.characters.length > 3) throw new Error('현재 3명까지 지원합니다. 가져올 캐릭터 범위를 줄여주세요.');
  plotRevision++;pendingVNFields.clear();globalThis.WWClearNPCReview?.();globalThis.WWClearPlayerReview?.();globalThis.WWClearIntroReview?.();
  for(const field of Object.values(vnFields)){ $(field.apply).disabled=true;$(`${field.prefix}-review`).hidden=true; }
  $('title').value = plot.title; $('premise').value = plot.premise; $('narrator').value = plot.narrator;
  $('opening').value = plot.opening;
  rowData.clear(); $('characters').replaceChildren();
  for (const c of plot.characters) addCharacter(c);
}
function saveJSON(value, name) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a'); link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function report(error) { $('run-status').textContent = error.message || String(error); }
$('add-character').addEventListener('click', () => { try { addCharacter(); saveDraft(); } catch (e) { report(e); } });
$('capture').addEventListener('click', async () => {
  try {
    if (!globalThis.chrome?.scripting) throw new Error('Chrome에 설치한 확장 패널에서 가져오기를 실행하세요.');
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error('활성 탭을 찾지 못했습니다.');
    const captures = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: captureCreatorPage });
    const source = captures[0]?.result;
    if (!source) throw new Error('페이지 정보를 가져오지 못했습니다.');
    const plot = WWStory.normalizeCapture(source);
    setPlot(plot); captureSource = { plotId: source.plotId, capturedAt: source.capturedAt, scope: source.scope };
    $('capture-status').textContent = `현재 화면에서 ${source.characters.length}명 가져옴. ${source.warnings.join(' ')}`;
    saveDraft();
  } catch (error) { $('capture-status').textContent = `가져오기 실패: ${error.message}`; }
});
$('input-file').addEventListener('change', async event => {
  try {
    const file = event.target.files[0]; if (!file) return;
    if (file.size > 200000) throw new Error('입력 파일은 200KB 이하여야 합니다.');
    const input = WWStory.validate(JSON.parse(await file.text()));
    setPlot(input.plot); captureSource = input.source || null;
    $('player-role').value = input.player.role; $('player-goal').value = input.player.goal; $('style').value = input.player.style;
    for (const key of ['runs', 'rounds', 'seed']) $(key).value = input[key];
    if ($('dialogue')) $('dialogue').value = input.dialogue || 'bounded';
    $('provider').value = input.provider.kind; $('model').value = input.provider.model || '';
    $('capture-status').textContent = '저장한 입력을 불러왔습니다. 현재 제타 편집기 내용과 다를 수 있습니다.';
    saveDraft();
  } catch (e) { report(e); } finally { event.target.value = ''; }
});
function exportStoryInput(){
 const status=$('export-input-status');
 try{
  if(!draftReady)throw new Error('입력 복원이 끝난 뒤 다시 눌러주세요.');
  const required=[['title','플롯 제목'],['premise','공개 세계관·상황'],['opening','시작 상황·에피소드'],['player-role','가상 플레이어의 역할'],['player-goal','가상 플레이어의 목표']];
  for(const c of rowData.values()){required.push([c.name,'캐릭터 이름'],[c.description,'캐릭터 설명']);}
  const missing=required.map(([field,label])=>({element:typeof field==='string'?$(field):field,label})).filter(item=>!item.element.value.trim());
  if(missing.length){
   status.textContent=`저장하지 못했습니다. 비어 있는 필수 입력: ${missing.map(item=>item.label).join(', ')}. 내용을 입력한 뒤 다시 저장하세요.`;
   missing[0].element.focus?.();missing[0].element.scrollIntoView?.({block:'center'});return;
  }
  const input=readInput();saveJSON(input,'worldweaver-story-input.json');
  status.textContent='worldweaver-story-input.json 다운로드를 요청했습니다. Chrome 다운로드 목록에서 확인한 뒤 선택별 비교 화면에서 불러오세요.';
 }catch(e){status.textContent=`실행 입력 저장 실패: ${e.message}`;}
}
$('export-input').addEventListener('click',exportStoryInput);
function renderBatch() {
  $('results').replaceChildren();
  if (!batch) return;
  for (const run of batch.runs) {
    const section = document.createElement('section');
    const title = document.createElement('h2'); title.textContent = `${batch.input.plot.title} · ${run.id} · seed ${run.seed} · ${run.status}`;
    section.append(title);
    const context = document.createElement('p');
    context.textContent = `${batch.input.provider.kind} · ${batch.input.player.style} · 실행 시점의 입력 기준 (현재 편집값과 다를 수 있음)`;
    section.append(context);
    if (run.error) { const error = document.createElement('p'); error.textContent = run.error; section.append(error); }
    for (const turn of run.turns) {
      const detail = document.createElement('details');
      const label = document.createElement('summary'); label.textContent = `${turn.round}라운드 · ${turn.name}: ${turn.action}`;
      const say = document.createElement('p'); say.textContent = turn.say;
      const ref = document.createElement('small'); ref.textContent = `${turn.id} · AI 역할극 / 행동의 물리적 결과 미판정`;
      if(turn.dialogue?.responseOrigin==='bounded-diversity-repair'){const repair=document.createElement('small');repair.textContent='반복 완화: 허용된 대화 제안으로 교체 · 자유 생성 아님';detail.append(repair);}
      detail.append(label, say, ref); section.append(detail);
    }
    $('results').append(section);
  }
}
$('run-batch').addEventListener('click', async () => {
  if (controller) return;
  let input;
  try { input = readInput(); } catch (e) { report(e); return; }
  controller = new AbortController(); batch = null;
  $('results').replaceChildren(); $('export-batch').disabled = true;
  const lock = [...document.querySelectorAll('input,textarea,select,button')].filter(e => e !== $('cancel'));
  const oldStates = lock.map(e => e.disabled);
  lock.forEach(e => { e.disabled = true; }); $('cancel').disabled = false;
  const total = input.runs * input.rounds * (input.plot.characters.length + 1);
  $('run-status').textContent = `${input.runs}회 · 총 ${total}턴 시작 · ${input.provider.kind}`;
  try {
    batch = await WWStory.runBatch(input, { signal: controller.signal, onProgress: p => {
      $('run-status').textContent = `${p.run}/${input.runs}회 · ${p.round}라운드 · ${p.calls}/${p.total}턴 완료`;
    } });
    renderBatch();
    $('run-status').textContent = `${batch.status} · ${batch.runs.filter(r => r.status === 'complete').length}/${input.runs}회 완료 · ${input.provider.kind}`;
  } catch (e) { report(e); }
  finally {
    lock.forEach((e, i) => { e.disabled = oldStates[i]; });
    $('cancel').disabled = true; $('export-batch').disabled = !batch; controller = null;
  }
});
$('cancel').addEventListener('click', () => controller?.abort());
$('export-batch').addEventListener('click', () => { if (batch) saveJSON(batch, 'worldweaver-story-batch.json'); });
addCharacter();

// E02-T03/T04: 필드별 부분 수집 → 검토 → 명시 적용. 빈/미수집은 기존 값 보존.
const vnFields={premise:{read:'capture-vn',apply:'apply-vn',prefix:'vn',label:'세계관',tab:'콘텐츠'},title:{read:'capture-vn-title',apply:'apply-vn-title',prefix:'vn-title',label:'제목',tab:'소개'}};
const pendingVNFields=new Map();let vnCapturing=false;
async function readVNField(key) {
 const config=vnFields[key];if(vnCapturing || controller)return;
 const revision=plotRevision;
 vnCapturing=true;for(const field of Object.values(vnFields))$(field.read).disabled=true;
 $(config.apply).disabled=true;pendingVNFields.delete(key);$(`${config.prefix}-review`).hidden=true;
 try {
  if(!globalThis.chrome?.scripting)throw new Error('Chrome 확장 패널에서 실행하세요.');
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  if(!Number.isInteger(tab?.id))throw new Error('활성 탭을 찾지 못했습니다.');
  if(tab.url){const url=new URL(tab.url);if(!((url.origin==='https://zeta-ai.io' && /^\/ko\/zeta-labs\/?$/.test(url.pathname)) || (url.origin==='https://labs.zeta-ai.io' && /^\/ko\/vn\/plots\/[^/]+\/edit\/?$/.test(url.pathname))))throw new Error('제타 VN 제작 탭에서 실행하세요.');}
  if(!await chrome.permissions.contains({origins:['https://zeta-ai.io/*','https://labs.zeta-ai.io/*']}))throw new Error('VN 연결 검증 화면에서 제타·labs 읽기 권한을 먼저 허용하세요.');
  const results=await chrome.scripting.executeScript({target:{tabId:tab.id,allFrames:true},func:captureVNWorldPage,args:[key]});
  if(revision!==plotRevision)throw new Error('입력 프로젝트가 바뀌었습니다. 다시 읽어주세요.');
  const source=WWVNWorld.select(results,key);
  if(source.status!=='collected')throw new Error(source.status==='empty'?`제타 ${config.label}이 비어 있습니다. 기존 입력은 유지합니다.`:`${config.tab} 탭에서 ${config.label}을 보이게 한 뒤 다시 읽어주세요. 기존 입력은 유지합니다.`);
  pendingVNFields.set(key,source);$(`${config.prefix}-preview`).value=source.value;
  $(`${config.prefix}-source`).textContent=`출처: ${source.origin}${source.path} · 수집: ${source.capturedAt} · ${source.value.length}자`;
  $(`${config.prefix}-review`).hidden=false;$(config.apply).disabled=false;$(`${config.prefix}-status`).textContent=`${config.label}을 읽었습니다. 원문을 확인하고 적용하세요.`;
 }catch(error){$(`${config.prefix}-status`).textContent=`${config.label} 읽기 실패: ${error.message}`;}
 finally{vnCapturing=false;for(const field of Object.values(vnFields))$(field.read).disabled=false;}
}
function applyVNField(key) {
 if(controller || vnCapturing)return;
 const source=pendingVNFields.get(key);if(!source)return;
 const partial=['partial-vn-world','partial-vn-fields'].includes(captureSource?.scope);
 const fieldSources=partial?{...captureSource.fieldSources}:{};
 // 이미 적용한 다른 VN 필드가 별도 플롯이면 자동 혼합하지 않는다.
 if(Object.entries(fieldSources).some(([field,meta])=>field!==key && meta.plotId!==source.plotId)) {
  $(`${vnFields[key].prefix}-status`).textContent='다른 플롯에서 가져온 VN 필드가 있습니다. 같은 플롯의 입력 파일을 불러오거나 필드를 다시 확인하세요.';return;
 }
 $(key).value=source.value;
 fieldSources[key]={kind:'vn',origin:source.origin,path:source.path,plotId:source.plotId,capturedAt:source.capturedAt,frameId:source.frameId};
 captureSource={scope:'partial-vn-fields',baseSource:(partial?captureSource.baseSource:captureSource) || null,fieldSources};
 const config=vnFields[key];$(`${config.prefix}-status`).textContent=`확인한 ${config.label}만 적용했습니다. 다른 입력은 현재 값을 유지합니다.`;
 $(config.apply).disabled=true;pendingVNFields.delete(key);saveDraft();
}
for(const [key,field]of Object.entries(vnFields)) {
 $(field.read).addEventListener('click',()=>readVNField(key));$(field.apply).addEventListener('click',()=>applyVNField(key));
}

// 확장 저장소에 저장하고 읽기 대조가 끝나야 저장 성공으로 표시한다.
let draftWrites=Promise.resolve();
function makeDraft(){
 const fields=Object.fromEntries(Object.keys(WWCreatorDraft.LIMITS).map(key=>[key,String($(key).value)]));
 return WWCreatorDraft.validate({format:'worldweaver.creator-draft',version:'1.0',savedAt:new Date().toISOString(),fields,
  characters:[...rowData.values()].map(c=>({id:c.id,name:c.name.value,description:c.description.value})),source:captureSource});
}
function saveDraft(){
 if(!draftReady)return;
 try{
  const storage=globalThis.chrome?.storage?.local;
  if(storage){
   const draft=makeDraft();$('draft-status').textContent='현재 입력을 저장하고 확인하는 중입니다…';
   draftWrites=draftWrites.then(async()=>{
    await storage.set({[WWCreatorDraft.KEY]:draft});
    const saved=(await storage.get(WWCreatorDraft.KEY))[WWCreatorDraft.KEY];
    if(!WWCreatorDraft.equivalent(saved,draft))throw new Error('저장 후 읽은 입력이 일치하지 않습니다.');
    $('draft-status').textContent='저장 확인됨 · 확장 저장소에서 제목·세계관과 현재 입력을 다시 읽어 대조했습니다.';
   }).catch(error=>{$('draft-status').textContent=`저장 실패: ${error.message} · 현재 화면의 입력은 유지됩니다.`;});
   return draftWrites;
  }
  if(globalThis.chrome?.runtime?.id)throw new Error('확장 저장소 권한이 없습니다. 확장을 새로고침하세요.');
  const legacy=globalThis.localStorage;
  if(!legacy){$('draft-status').textContent='현재 환경에서는 임시 저장소를 사용할 수 없습니다.';return;}
  const draft=makeDraft();legacy.setItem(WWCreatorDraft.KEY,JSON.stringify(draft));
  if(legacy.getItem(WWCreatorDraft.KEY)!==JSON.stringify(draft))throw new Error('임시 저장 확인에 실패했습니다.');
  $('draft-status').textContent='저장 확인됨 · 이 브라우저의 입력을 다시 읽어 대조했습니다.';
 }catch(error){$('draft-status').textContent=`저장 실패: ${error.message} · 현재 입력은 유지됩니다. 입력 파일로 따로 저장하세요.`;}
}
function applySavedDraft(raw){
 const draft=WWCreatorDraft.validate(raw);
 setPlot({title:draft.fields.title,premise:draft.fields.premise,narrator:draft.fields.narrator,opening:draft.fields.opening,characters:draft.characters});
 for(const [key,value]of Object.entries(draft.fields))if(Object.hasOwn(WWCreatorDraft.LIMITS,key))$(key).value=value;
 captureSource=draft.source;
 $('draft-status').textContent=`입력 복원됨 · 제목·세계관과 입력을 복원했습니다 (${draft.savedAt}).`;
 return draft;
}
function readLegacyDraft(){
 const text=globalThis.localStorage?.getItem(WWCreatorDraft.KEY);if(!text)return null;
 if(text.length>220000)throw new Error('임시 입력 크기를 초과했습니다.');
 return WWCreatorDraft.validate(JSON.parse(text));
}
function restoreDraft(){
 const storage=globalThis.chrome?.storage?.local;
 if(storage){
  $('draft-status').textContent='확장 저장소에서 입력을 복원하는 중입니다…';
  const controls=[...document.querySelectorAll('input,textarea,select,button')],previous=controls.map(e=>e.disabled);
  controls.forEach(e=>{e.disabled=true;});
  return storage.get(WWCreatorDraft.KEY).then(async data=>{
   let raw=data[WWCreatorDraft.KEY];
   if(!raw){
    raw=readLegacyDraft();
    if(raw){await storage.set({[WWCreatorDraft.KEY]:raw});const check=(await storage.get(WWCreatorDraft.KEY))[WWCreatorDraft.KEY];if(!WWCreatorDraft.equivalent(check,raw))throw new Error('기존 입력 이전 확인에 실패했습니다.');}
   }
   if(raw)applySavedDraft(raw);else $('draft-status').textContent='아직 저장된 입력이 없습니다. 입력 또는 가져오기·적용 후 자동 저장됩니다.';
  }).catch(error=>{$('draft-status').textContent=`복원 실패: ${error.message} · 저장 데이터는 삭제하지 않았습니다.`;})
    .finally(()=>{controls.forEach((e,i)=>{e.disabled=previous[i];});draftReady=true;});
 }
 try{
  if(globalThis.chrome?.runtime?.id)throw new Error('확장 저장소 권한이 없습니다. 확장을 새로고침하세요.');
  const raw=readLegacyDraft();if(raw)applySavedDraft(raw);else $('draft-status').textContent='아직 저장된 입력이 없습니다.';
 }catch(error){$('draft-status').textContent=`복원 실패: ${error.message} · 저장 데이터는 삭제하지 않았습니다.`;}
 draftReady=true;
}
for(const key of ['title','premise','narrator','opening','player-role','player-goal','style','runs','rounds','seed','provider','model']){
 $(key).addEventListener('input',saveDraft);$(key).addEventListener('change',saveDraft);
}
$('save-draft').addEventListener('click',saveDraft);
globalThis.WWCreatorReady=Promise.resolve(restoreDraft());
