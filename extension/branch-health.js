"use strict";
// 선택지 모듈 자체가 로드되지 않아도 무반응 대신 원인을 표시한다.
(()=>{
 const status=()=>document.getElementById('vn-choices-status');
 const show=message=>{if(status())status().textContent=message;};
 window.addEventListener('error',event=>show(`비교 화면 오류: ${event.message || '화면 파일을 읽지 못했습니다.'} · 확장 0.3.24을 새로고침하고 오른쪽 WorldWeaver 화면을 다시 열어주세요.`));
 window.addEventListener('unhandledrejection',event=>show(`비교 화면 처리 오류: ${event.reason?.message || '읽기·저장 요청 실패'}`));
 document.getElementById('capture-vn-choices').addEventListener('click',()=>{
  if(!globalThis.WWChoicesUIReady)show('선택지 기능을 초기화하지 못했습니다. 확장 0.3.24을 새로고침하고 오른쪽 WorldWeaver 화면을 다시 열어주세요.');
 },true);
})();
