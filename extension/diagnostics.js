"use strict";
const $=id=>document.getElementById(id);let report=null;
const VN_ORIGINS=['https://zeta-ai.io/*','https://labs.zeta-ai.io/*'];
function isVNTabURL(value) {
 try { const url=new URL(value);return (url.origin==='https://zeta-ai.io' && /^\/ko\/zeta-labs\/?$/.test(url.pathname)) || (url.origin==='https://labs.zeta-ai.io' && /^\/ko\/vn\/plots\/[^/]+\/edit\/?$/.test(url.pathname)); } catch { return false; }
}
$('grant').addEventListener('click',async()=>{try{
 if(!globalThis.chrome?.permissions)throw new Error('설치한 Chrome 확장 패널에서 실행하세요.');
 const granted=await chrome.permissions.request({origins:VN_ORIGINS});
 $('status').textContent=granted?'프레임 권한을 받았습니다. 현재 화면 검사를 누르세요.':'권한이 허용되지 않았습니다.';
}catch(error){$('status').textContent=error.message;}});
$('probe').addEventListener('click',async()=>{try{
 if(!globalThis.chrome?.scripting)throw new Error('일반 파일 화면에서는 검사할 수 없습니다. 설치한 확장 패널에서 실행하세요.');
 report=null;$('save').disabled=true;$('report').textContent='';
 const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
 if(!Number.isInteger(tab?.id))throw new Error('활성 탭을 찾지 못했습니다.');
 // tab.url은 권한 상태에 따라 생략될 수 있다. 주소 부재는 미지원 탭의 증거가 아니다.
 if(tab.url && !isVNTabURL(tab.url))throw new Error('현재 활성 탭이 제타 VN 제작기가 아닙니다. 제타 제작 탭으로 돌아온 뒤 검사하세요.');
 if(!await chrome.permissions.contains({origins:VN_ORIGINS}))throw new Error('제타 바깥 페이지와 VN 편집 프레임 권한이 필요합니다. 위 권한 요청 버튼을 다시 눌러주세요.');
 const results=await chrome.scripting.executeScript({target:{tabId:tab.id,allFrames:true},func:probeVNFrame,args:[$('values').checked]});
 const frames=results.filter(r=>r.result?.supported).map(r=>({frameId:r.frameId,...r.result}));
 if(frames.length!==1)throw new Error(`VN 편집 프레임이 ${frames.length}개 읽혔습니다. 제타 VN 제작 탭인지, 프레임 로딩이 끝났는지 확인하세요.`);
 report={format:'worldweaver.vn-probe',version:'1.0',diagnosticVersion:'0.3.19',tabUrlAvailable:Boolean(tab.url),includesValues:$('values').checked,screenLabel:$('probe-kind')?.value || 'general',frames};
 report.assessment=assessVNProbe(report);
 $('report').textContent=JSON.stringify(report,null,2);$('save').disabled=false;
 $('status').textContent=report.assessment.readyForReview?'VN 프레임 읽기 성공. 원문과 순서를 대조할 자료가 준비됐습니다.':'VN 프레임 읽기 성공 · 자료 보완 필요: '+report.assessment.issues.join(' ');
}catch(error){$('status').textContent=`검사 실패: ${error.message}`;}});
$('save').addEventListener('click',()=>{if(!report)return;const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`worldweaver-vn-probe-${report.screenLabel}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
