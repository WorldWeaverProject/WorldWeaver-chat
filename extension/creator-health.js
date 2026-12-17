"use strict";
// 로드 오류를 빈 입력 화면으로 오해하지 않도록 사용자에게 표시한다.
window.addEventListener('error',event=>{
 const status=document.getElementById('draft-status');if(status)status.textContent=`화면 초기화 오류: ${event.message || '필요한 파일을 읽지 못했습니다.'} · 확장 버전 0.3.26을 확인하세요.`;
});
window.addEventListener('unhandledrejection',event=>{
 const status=document.getElementById('draft-status');if(status)status.textContent=`처리 오류: ${event.reason?.message || '저장·복원 중 오류가 발생했습니다.'}`;
});
