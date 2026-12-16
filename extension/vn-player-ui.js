"use strict";
let pendingVNPlayer=null,playerReading=false;
function clearPlayerReview(){pendingVNPlayer=null;$('apply-vn-player').disabled=true;$('vn-player-review').hidden=true;}
globalThis.WWClearPlayerReview=clearPlayerReview;
$('capture-vn-player').addEventListener('click',async()=>{
 if(playerReading || controller || vnCapturing || npcReading || !draftReady)return;
 playerReading=true;$('capture-vn-player').disabled=true;clearPlayerReview();const revision=plotRevision;
 try{
  if(!globalThis.chrome?.scripting)throw new Error('Chrome 확장 화면에서 실행하세요.');
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});if(!Number.isInteger(tab?.id))throw new Error('활성 탭을 찾지 못했습니다.');
  if(!await chrome.permissions.contains({origins:['https://zeta-ai.io/*','https://labs.zeta-ai.io/*']}))throw new Error('VN 연결 검증에서 읽기 권한을 먼저 허용하세요.');
  const results=await chrome.scripting.executeScript({target:{tabId:tab.id,allFrames:true},func:captureVNNPCPage,args:['player']});
  if(revision!==plotRevision)throw new Error('입력 프로젝트가 바뀌었습니다. 다시 읽어주세요.');
  const source=WWVNNPC.select(results,'player');
  if(source.status!=='collected')throw new Error(source.status==='empty'?'플레이어블의 이름과 인물 설명을 입력한 뒤 다시 읽어주세요.':'콘텐츠에서 플레이어블 캐릭터 편집 창을 열어주세요. 일반 등장인물 편집과 구분합니다.');
  pendingVNPlayer=source;$('vn-player-name').value=source.character.name;$('vn-player-short').value=source.character.shortDescription;$('vn-player-description').value=source.character.description;
  $('vn-player-source').textContent=`${source.origin}${source.path} · ${source.capturedAt} · 열린 편집 창 원문, 제타 등록 여부 미확인`;
  $('vn-player-review').hidden=false;$('apply-vn-player').disabled=false;$('vn-player-status').textContent='플레이어블 원문을 읽었습니다. 확인 후 역할에 적용하세요.';
 }catch(error){$('vn-player-status').textContent=`플레이어블 읽기 실패: ${error.message}`;}
 finally{playerReading=false;$('capture-vn-player').disabled=false;}
});
$('apply-vn-player').addEventListener('click',()=>{
 if(!pendingVNPlayer || controller || playerReading || vnCapturing || npcReading || !draftReady)return;
 try{
  const source=pendingVNPlayer,role=WWVNNPC.toPlayerRole(source);
  if(role.length>2000)throw new Error('플레이어 역할 길이를 초과했습니다.');
  const partial=['partial-vn-world','partial-vn-fields'].includes(captureSource?.scope),fieldSources=partial?{...captureSource.fieldSources}:{};
  if(Object.entries(fieldSources).some(([key,meta])=>key!=='player.role' && meta.plotId!==source.plotId))throw new Error('다른 플롯에서 가져온 VN 입력이 있습니다. 같은 플롯인지 확인하세요.');
  $('player-role').value=role;
  fieldSources['player.role']={kind:'vn-player-editor',origin:source.origin,path:source.path,plotId:source.plotId,capturedAt:source.capturedAt,frameId:source.frameId,registrationState:'unknown',name:source.character.name,shortDescription:source.character.shortDescription};
  captureSource={scope:'partial-vn-fields',baseSource:(partial?captureSource.baseSource:captureSource) || null,fieldSources};
  clearPlayerReview();saveDraft();$('vn-player-status').textContent='가상 플레이어 역할에 적용했습니다. 플레이어 목표·등장인물·세계관·제목은 유지했습니다.';
 }catch(error){$('vn-player-status').textContent=`플레이어 역할 적용 실패: ${error.message}`;}
});
