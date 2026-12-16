"use strict";
let pendingVNNPC=null,npcReading=false;
function clearNPCReview(){pendingVNNPC=null;$('apply-vn-npc').disabled=true;$('vn-npc-review').hidden=true;}
globalThis.WWClearNPCReview=clearNPCReview;
$('capture-vn-npc').addEventListener('click',async()=>{
 if(npcReading || controller || vnCapturing || !draftReady)return;
 npcReading=true;$('capture-vn-npc').disabled=true;clearNPCReview();const revision=plotRevision;
 try{
  if(!globalThis.chrome?.scripting)throw new Error('Chrome 확장 화면에서 실행하세요.');
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});if(!Number.isInteger(tab?.id))throw new Error('활성 탭을 찾지 못했습니다.');
  if(!await chrome.permissions.contains({origins:['https://zeta-ai.io/*','https://labs.zeta-ai.io/*']}))throw new Error('VN 연결 검증에서 읽기 권한을 먼저 허용하세요.');
  const results=await chrome.scripting.executeScript({target:{tabId:tab.id,allFrames:true},func:captureVNNPCPage});
  if(revision!==plotRevision)throw new Error('입력 프로젝트가 바뀌었습니다. 다시 읽어주세요.');
  const source=WWVNNPC.select(results);
  if(source.status!=='collected')throw new Error(source.status==='empty'?'제타 인물 이름과 상세 설명이 비어 있습니다. 두 값을 입력한 뒤 다시 읽어주세요.':'콘텐츠에서 등장인물 편집 창을 열어주세요. 플레이어블·의상 편집은 지원하지 않습니다.');
  pendingVNNPC=source;$('vn-npc-name').value=source.character.name;$('vn-npc-short').value=source.character.shortDescription;$('vn-npc-description').value=source.character.description;
  $('vn-npc-source').textContent=`${source.origin}${source.path} · ${source.capturedAt} · 열린 편집 창의 원문, 제타 등록 여부 미확인`;
  $('vn-npc-review').hidden=false;$('apply-vn-npc').disabled=false;$('vn-npc-status').textContent='인물 원문을 읽었습니다. 확인 후 확장에 추가하세요.';
 }catch(error){$('vn-npc-status').textContent=`인물 읽기 실패: ${error.message}`;}
 finally{npcReading=false;$('capture-vn-npc').disabled=false;}
});
$('apply-vn-npc').addEventListener('click',()=>{
 if(!pendingVNNPC || controller || npcReading || vnCapturing || !draftReady)return;
 try{
  const source=pendingVNNPC,character=WWVNNPC.toCharacter(source);
  const partial=['partial-vn-world','partial-vn-fields'].includes(captureSource?.scope),fieldSources=partial?{...captureSource.fieldSources}:{};
  if(Object.values(fieldSources).some(meta=>meta.plotId!==source.plotId))throw new Error('다른 플롯에서 가져온 VN 입력이 있습니다. 같은 플롯의 인물인지 확인하세요.');
  if([...rowData.values()].some(c=>c.name.value.trim()===character.name.trim()))throw new Error('같은 이름의 인물이 이미 있습니다. 기존 인물을 확인하세요. 자동으로 덮어쓰지 않습니다.');
  let target=[...rowData.values()].find(c=>!c.name.value.trim() && !c.description.value.trim());
  if(target){target.name.value=character.name;target.description.value=character.description;}else target=addCharacter(character);
  fieldSources[`characters.${target.id}`]={kind:'vn-npc-editor',origin:source.origin,path:source.path,plotId:source.plotId,capturedAt:source.capturedAt,frameId:source.frameId,registrationState:'unknown',shortDescription:source.character.shortDescription};
  captureSource={scope:'partial-vn-fields',baseSource:(partial?captureSource.baseSource:captureSource) || null,fieldSources};
  clearNPCReview();saveDraft();$('vn-npc-status').textContent='인물 한 명을 확장 입력에 추가했습니다. 제타의 인물 등록이나 원문은 변경하지 않았습니다.';
 }catch(error){$('vn-npc-status').textContent=`인물 추가 실패: ${error.message}`;}
});
