"use strict";
let introReview=null,introReading=false,introRevision=0;
function clearIntroReview(){introRevision++;introReview=null;$('vn-intro-review').hidden=true;$('apply-vn-intro').disabled=true;}
globalThis.WWClearIntroReview=clearIntroReview;
function introCompatible(source,plotId){return (!source?.plotId || source.plotId===plotId) && !Object.values(source?.fieldSources || {}).some(m=>m.plotId && m.plotId!==plotId) && (!source?.baseSource || introCompatible(source.baseSource,plotId));}
async function introReadStep(promise,label){let timer;try{return await Promise.race([promise,new Promise((resolve,reject)=>{timer=setTimeout(()=>reject(new Error(`${label} 응답이 없습니다. 제타 제작 탭을 활성화하고 다시 읽어주세요.`)),10000);})]);}finally{clearTimeout(timer);}}
$('capture-vn-intro').addEventListener('click',async()=>{
 if(!draftReady || controller || vnCapturing || npcReading || playerReading || introReading){$('vn-intro-status').textContent='다른 작업을 마친 뒤 읽어주세요.';return;}
 introReading=true;clearIntroReview();const revision=introRevision,project=plotRevision,opening=$('opening').value;
 try{
  $('vn-intro-status').textContent='인트로 읽기 권한을 확인하는 중…';
  if(!globalThis.chrome?.scripting)throw new Error('Chrome 확장 화면에서 실행하세요.');
  if(!await introReadStep(chrome.permissions.contains({origins:['https://zeta-ai.io/*','https://labs.zeta-ai.io/*']}),'권한 확인'))throw new Error('VN 연결 검증에서 읽기 권한을 먼저 허용하세요.');
  const [tab]=await introReadStep(chrome.tabs.query({active:true,currentWindow:true}),'현재 탭 확인');if(!Number.isInteger(tab?.id))throw new Error('활성 탭을 찾지 못했습니다.');
  $('vn-intro-status').textContent='열린 인트로 편집 창을 읽는 중…';
  const source=WWVNIntro.select(await introReadStep(chrome.scripting.executeScript({target:{tabId:tab.id,allFrames:true},func:captureVNIntroPage}),'인트로 읽기'));
  if(revision!==introRevision || project!==plotRevision || opening!==$('opening').value)throw new Error('입력이 바뀌었습니다. 다시 읽어주세요.');
  if(!introCompatible(captureSource,source.plotId))throw new Error('다른 플롯에서 가져온 입력이 있습니다. 같은 플롯인지 확인하세요.');
  introReview={source,project,opening};$('vn-intro-preview').value=WWVNIntro.preview(source);$('vn-intro-source').textContent=`총 ${source.total}턴 · 빈 턴 ${source.turns.filter(t=>!t.text.trim()).length}개 · ${source.origin}${source.path} · ${source.capturedAt}`;
  $('vn-intro-review').hidden=false;$('apply-vn-intro').disabled=false;$('vn-intro-status').textContent='원문을 읽었습니다. 시작 상황은 아직 바뀌지 않았습니다. 확인 후 적용하세요.';
 }catch(e){$('vn-intro-status').textContent=`인트로 읽기 실패: ${e.message}`;}
 finally{introReading=false;}
});
$('apply-vn-intro').addEventListener('click',()=>{
 if(!draftReady || controller || introReading){$('vn-intro-status').textContent='다른 작업을 마친 뒤 적용하세요.';return;}
 try{
  if(!introReview)throw new Error('인트로를 먼저 읽어주세요.');const {source,project,opening}=introReview;
  if(project!==plotRevision || opening!==$('opening').value)throw new Error('시작 상황 또는 프로젝트가 바뀌었습니다. 다시 읽어주세요.');
  if(!introCompatible(captureSource,source.plotId))throw new Error('다른 플롯의 입력과 함께 적용할 수 없습니다.');
  const partial=['partial-vn-world','partial-vn-fields'].includes(captureSource?.scope),fieldSources=partial?{...captureSource.fieldSources}:{};
  const nextOpening=WWVNIntro.opening(source);$('opening').value=nextOpening;fieldSources.opening={kind:'vn-intro-narrator-turns',origin:source.origin,path:source.path,plotId:source.plotId,capturedAt:source.capturedAt,frameId:source.frameId,total:source.total,turns:structuredClone(source.turns),omittedEmptyIndices:source.turns.filter(t=>!t.text.trim()).map(t=>t.index)};
  captureSource={scope:'partial-vn-fields',baseSource:(partial?captureSource.baseSource:captureSource) || null,fieldSources};
  clearIntroReview();saveDraft();$('vn-intro-status').textContent='시작 상황에 순서대로 적용했습니다. 미리보기에 표시한 빈 턴은 제외했고 원문 전체는 출처에 보관했습니다. 위쪽 저장 상태도 확인하세요.';
 }catch(e){$('vn-intro-status').textContent=`인트로 적용 실패: ${e.message}`;}
});
