"use strict";
let transferBusy=false;
$('send-to-branch').addEventListener('click',async()=>{
 const status=$('transfer-status');if(transferBusy)return;
 try{
  if(!draftReady || controller)throw new Error('입력 복원 또는 실행을 마친 뒤 이동해주세요.');
  const story=readInput();
  if(!globalThis.chrome?.storage?.local)throw new Error('Chrome 확장 화면에서 사용하세요. 파일 저장·불러오기도 사용할 수 있습니다.');
  transferBusy=true;$('send-to-branch').disabled=true;status.textContent='현재 입력을 저장하고 비교 화면으로 전달하는 중…';
  const id=crypto.randomUUID(),key='worldweaver.branch-handoff.v1',record={id,story};
  await chrome.storage.local.set({[key]:record});const saved=(await chrome.storage.local.get(key))[key];
  if(!WWCreatorDraft.equivalent(saved,record))throw new Error('전달할 입력의 저장 확인에 실패했습니다.');
  await saveDraft();
  location.href=`branch.html?handoff=${encodeURIComponent(id)}`;
 }catch(e){status.textContent=`비교 화면으로 전달하지 못했습니다: ${e.message}`;}
 finally{transferBusy=false;$('send-to-branch').disabled=false;}
});
