"use strict";
globalThis.WWBranchTransferReady=(async()=>{
 const id=typeof location==='undefined'?null:new URLSearchParams(location.search).get('handoff');if(!id)return;
 const controls=['file','capture-vn-choices','restore-vn-choices'].map(el),states=controls.map(e=>e.disabled);controls.forEach(e=>e.disabled=true);
 try{
  el('transfer-status').textContent='플롯 입력 화면에서 전달한 입력을 불러오는 중…';
  if(!globalThis.chrome?.storage?.local)throw new Error('확장 저장소를 사용할 수 없습니다.');
  const record=(await chrome.storage.local.get('worldweaver.branch-handoff.v1'))['worldweaver.branch-handoff.v1'];
  if(!record || record.id!==id)throw new Error('전달한 입력을 찾지 못했습니다. 플롯 입력에서 다시 전달해주세요.');
  loadBranchInput(WWStory.validate(record.story));
  el('transfer-status').textContent='현재 플롯 입력을 전달받았습니다. 파일을 불러올 필요 없이 VN 선택지를 읽고 적용하세요. 이전 비교 선택·승인 사건·결과는 가져오지 않았습니다.';
 }catch(e){el('transfer-status').textContent=`입력 전달 실패: ${e.message} 기존 파일 불러오기도 사용할 수 있습니다.`;}
 finally{controls.forEach((e,i)=>e.disabled=states[i]);}
})();
