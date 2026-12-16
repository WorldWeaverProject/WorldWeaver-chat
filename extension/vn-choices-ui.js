"use strict";
const VN_CHOICES_KEY='worldweaver.vn-choices-branch.v1';
let choicesReview=null,choicesBusy=false,choicesRevision=0;
function clearChoicesReview(){choicesRevision++;choicesReview=null;el('vn-choices-review').hidden=true;el('apply-vn-choices').disabled=true;}
globalThis.WWClearChoicesReview=clearChoicesReview;
function sameVNPlot(source,plotId){
 if(source?.plotId && source.plotId!==plotId)return false;
 return !Object.values(source?.fieldSources || {}).some(meta=>meta.plotId && meta.plotId!==plotId) && (!source?.baseSource || sameVNPlot(source.baseSource,plotId));
}
el('capture-vn-choices').addEventListener('click',async()=>{
 if(controller || choicesBusy){el('vn-choices-status').textContent=controller?'실행 중에는 읽을 수 없습니다. 실행을 마치거나 중단해주세요.':'선택지를 읽거나 저장하는 중입니다. 잠시 기다려주세요.';return;}
 choicesBusy=true;clearChoicesReview();const revision=choicesRevision,story=JSON.stringify(storyInput);
 try{
  el('vn-choices-status').textContent='1/3 · 실행 입력과 읽기 권한을 확인하는 중…';
  if(!storyInput)throw new Error('실행 입력을 먼저 불러오세요.');
  if(!globalThis.chrome?.scripting)throw new Error('Chrome 확장 화면에서 실행하세요.');
  if(!await choicesReadStep(chrome.permissions.contains({origins:['https://zeta-ai.io/*','https://labs.zeta-ai.io/*']}),'읽기 권한 확인'))throw new Error('VN 연결 검증에서 읽기 권한을 먼저 허용하세요.');
  el('vn-choices-status').textContent='2/3 · 현재 제타 탭을 확인하는 중…';
  const [tab]=await choicesReadStep(chrome.tabs.query({active:true,currentWindow:true}),'현재 탭 확인');if(!Number.isInteger(tab?.id))throw new Error('활성 탭을 찾지 못했습니다.');
  el('vn-choices-status').textContent='3/3 · 제타 VN 프레임의 선택지를 읽는 중…';
  const source=WWVNChoices.select(await choicesReadStep(chrome.scripting.executeScript({target:{tabId:tab.id,allFrames:true},func:captureVNChoicesPage}),'제타 VN 프레임 읽기'));
  if(revision!==choicesRevision || story!==JSON.stringify(storyInput))throw new Error('입력이 바뀌었습니다. 다시 읽어주세요.');
  if(!sameVNPlot(storyInput.source,source.plotId))throw new Error('실행 입력과 다른 플롯입니다. 같은 플롯의 입력을 불러오세요.');
  const checks=[];el('vn-choices-list').replaceChildren();
  for(const c of source.choices){const label=node('label'),check=node('input');check.type='checkbox';check.checked=source.choices.length<=3;label.append(check,node('span',`선택지 ${c.index}: ${c.action}`));el('vn-choices-list').append(label);checks.push(check);}
  choicesReview={source,checks,story};el('vn-choices-source').textContent=`${source.origin}${source.path} · ${source.capturedAt} · ${source.choices.length}개 원문`;
  el('vn-choices-review').hidden=false;el('apply-vn-choices').disabled=false;el('vn-choices-status').textContent=source.choices.length===4?'4개를 읽었습니다. 비교할 2~3개를 직접 선택하세요.':'선택지 원문을 읽었습니다. 아직 A·B에는 적용하지 않았습니다. 아래 원문을 확인하고 ‘확인한 선택지 적용’을 눌러주세요.';
 }catch(e){el('vn-choices-status').textContent=`선택지 읽기 실패: ${e.message}`;}
 finally{choicesBusy=false;}
});
el('apply-vn-choices').addEventListener('click',async()=>{
 if(!choicesReview || controller || choicesBusy)return;
 try{
  const {source,checks,story}=choicesReview;
  if(story!==JSON.stringify(storyInput))throw new Error('입력이 바뀌었습니다. 다시 읽어주세요.');
  const chosen=source.choices.filter((c,i)=>checks[i].checked);if(chosen.length<2 || chosen.length>3)throw new Error('비교할 선택지를 2~3개 선택하세요.');
  choiceIds=['a','b','c'];['a','b','c'].forEach((key,i)=>{el(`choice-${key}`).value=chosen[i]?.action || '';el(`private-${key}`).value='';});
  eventRows.clear();el('event-rules').replaceChildren();result=null;render();el('save-result').disabled=true;
  const old=storyInput.source,partial=['partial-vn-fields','partial-vn-world'].includes(old?.scope);
  storyInput={...storyInput,source:{scope:'partial-vn-fields',baseSource:(partial?old.baseSource:old) || null,fieldSources:{...(partial?old.fieldSources:{}),choices:{kind:'vn-visible-choices',plotId:source.plotId,origin:source.origin,path:source.path,capturedAt:source.capturedAt,frameId:source.frameId,indices:chosen.map(c=>c.index)}}}};
  clearChoicesReview();estimate();
  el('vn-choices-status').textContent='선택지를 적용했습니다. 이전 비공개 의도·승인 사건·결과는 초기화했습니다.';
  const draft=input();
  if(!globalThis.chrome?.storage?.local)throw new Error('확장 저장소를 사용할 수 없습니다. 비교 입력 저장으로 파일을 보관하세요.');
  choicesBusy=true;await chrome.storage.local.set({[VN_CHOICES_KEY]:draft});const data=await chrome.storage.local.get(VN_CHOICES_KEY);
  const ordered=value=>Array.isArray(value)?value.map(ordered):value && typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,ordered(value[key])])):value;
  if(JSON.stringify(ordered(data[VN_CHOICES_KEY]))!==JSON.stringify(ordered(draft)))throw new Error('저장 확인에 실패했습니다. 비교 입력을 파일로 저장하세요.');
  el('vn-choices-status').textContent+=' 비교 입력 저장 확인됨.';
 }catch(e){el('vn-choices-status').textContent=`적용·저장 상태 확인: ${e.message}`;}
 finally{choicesBusy=false;}
});
el('restore-vn-choices').addEventListener('click',async()=>{
 if(controller || choicesBusy)return;choicesBusy=true;clearChoicesReview();const revision=choicesRevision;
 try{if(!globalThis.chrome?.storage?.local)throw new Error('Chrome 확장 저장소에서만 복원할 수 있습니다.');const data=await chrome.storage.local.get(VN_CHOICES_KEY);if(revision!==choicesRevision)throw new Error('입력이 바뀌었습니다.');if(!data[VN_CHOICES_KEY])throw new Error('저장한 선택 비교 입력이 없습니다.');loadBranchInput(WWBranch.validate(data[VN_CHOICES_KEY]));el('vn-choices-status').textContent='저장한 실행 입력과 선택지를 복원했습니다. 현재 제타 내용과 대조하세요.';}
 catch(e){el('vn-choices-status').textContent=`복원 실패: ${e.message}`;}finally{choicesBusy=false;}
});

async function choicesReadStep(promise,label){
 let timer;try{return await Promise.race([promise,new Promise((resolve,reject)=>{timer=setTimeout(()=>reject(new Error(`${label} 응답이 10초 안에 오지 않았습니다. 제타 제작 탭을 활성화한 뒤 다시 읽어주세요.`)),10000);})]);}finally{clearTimeout(timer);}
}
globalThis.WWChoicesUIReady=true;
el('vn-choices-status').textContent='선택지 읽기 준비됨 · 실행 입력을 불러오고 제타 인트로 탭을 열어주세요.';
