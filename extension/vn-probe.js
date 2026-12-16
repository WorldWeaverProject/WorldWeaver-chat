"use strict";
// 읽기 전용 진단: 앱 내부 상태·쿠키·네트워크 API·원문 수정에 접근하지 않는다.
function probeVNFrame(includeValues = false) {
  const url = new URL(location.href);
  if (url.origin !== 'https://labs.zeta-ai.io' || !/^\/ko\/vn\/plots\/[^/]+\/edit\/?$/.test(url.pathname)) return {supported:false};
  const visible = element => element.getClientRects().length > 0;
  const fields = Array.from(document.querySelectorAll('input,textarea,select,[contenteditable="true"],[role="textbox"],[role="combobox"]')).filter(visible).filter(e => !['password','file','hidden'].includes(e.type));
  const valueOf = element => typeof element.value === 'string' ? element.value : typeof element.innerText === 'string' ? element.innerText : '';
  const describe = element => ({tag:element.tagName.toLowerCase(),id:element.id || null,role:element.getAttribute('role'),testId:element.getAttribute('data-testid'),labelledBy:element.getAttribute('aria-labelledby')});
  const inspected = fields.map(e => {
    const value=valueOf(e), ancestors=[];
    for(let parent=e.parentElement,depth=0;parent && depth<6;parent=parent.parentElement,depth++){
      const item=describe(parent);if(includeValues && typeof parent.innerText==='string'){item.textSnippet=parent.innerText.slice(0,240);item.snippetTruncated=parent.innerText.length>240;}ancestors.push(item);
    }
    return {...describe(e),enclosingDialog:e.closest?.('[role="dialog"]') ? describe(e.closest('[role="dialog"]')) : null,name:e.name || null,type:e.type || null,placeholder:e.getAttribute('placeholder'),ariaLabel:e.getAttribute('aria-label'),length:value.length,contentEditable:e.getAttribute('contenteditable')==='true',ancestors,
      ...(includeValues ? {value,...(e.selectedOptions ? {selectedOptions:Array.from(e.selectedOptions).map(o=>({value:o.value,text:o.text}))}:{}),labels:Array.from(e.labels || []).map(label=>label.innerText || '')} : {})};
  });
  const regions=Array.from(document.querySelectorAll('[role="dialog"],[role="tabpanel"]')).filter(visible).map(region=>{
    const item=describe(region);if(includeValues){const text=typeof region.innerText==='string'?region.innerText:'';item.text=text.slice(0,12000);item.truncated=text.length>12000;}return item;
  });
  const known = {};
  for (const id of ['world-setting','about-title','about-short-desc','about-long-desc']) {
    const field=fields.find(e=>e.id === id);
    known[id] = field ? {status:valueOf(field) ? 'collected':'empty',length:valueOf(field).length,...(includeValues ? {value:valueOf(field)} : {})} : {status:'not-collected'};
  }
  return {supported:true,origin:url.origin,path:url.pathname,plotId:url.pathname.split('/')[4],capturedAt:new Date().toISOString(),known,fields:inspected,regions,
    scope:'visible-fields-only',warnings:['닫힌 탭·접힌 항목·다른 인물의 필드는 포함하지 않습니다.','이 결과는 자동 가져오기 완료가 아니라 DOM과 프레임 접근 확인용입니다.']};
}
// 진단 자료의 빠진 부분만 판별한다. 턴/화자 추출이 완료됐다는 판정은 하지 않는다.
function assessVNProbe(report){
 const issues=[],notes=[];const frame=report.frames?.[0],fields=frame?.fields || [],regions=frame?.regions || [];
 if(!report.includesValues)issues.push('원문 값도 표시하기를 켠 뒤 다시 검사하세요. 현재 파일에는 실제 문장이 없습니다.');
 if(report.screenLabel==='choices'){
  const placeholder='예) *그의 말에 기쁜 듯 살짝 웃으며, 눈을 마주본다.* 고마워, 나도 즐거웠어';
  const choices=fields.filter(f=>f.tag==='textarea' && f.placeholder===placeholder);
  const countText=regions.filter(r=>r.role==='tabpanel').map(r=>r.text || '').join('\n');
  const total=Number(/선택지\s*(\d+)\s*\/\s*4/.exec(countText)?.[1] || 0);
  if(choices.length<2 || (total>0 && choices.length<total))issues.push(`선택지 입력 ${choices.length}개만 읽혔습니다. 제타 인트로 탭에서 선택지들을 모두 펼쳐주세요.`);
  if(report.includesValues && choices.filter(f=>typeof f.value==='string' && f.value.trim()).length<2)issues.push('내용이 있는 선택지가 2개 이상 필요합니다. 서로 다른 문장을 입력한 뒤 검사하세요.');
  notes.push('선택지 원문과 순서를 사람이 대조한 뒤에만 가져오기를 구현합니다.');
 }else if(report.screenLabel==='intro'){
  const dialogs=regions.filter(r=>r.role==='dialog'),ids=new Set(dialogs.map(r=>r.id).filter(Boolean));
  const editorFields=fields.filter(f=>[...(f.ancestors || []),f.enclosingDialog].filter(Boolean).some(a=>a.role==='dialog' && (!a.id || ids.has(a.id))));
  const isGenerationRequest=f=>f.placeholder?.startsWith('첫 장면의 상황, 분위기, 전개를 적어 주세요.')===true;
  const direction=editorFields.some(isGenerationRequest);
  if(!dialogs.length)issues.push('제타에서 인트로 편집 창을 열어주세요.');
  if(direction)issues.push('현재는 인트로 생성 요청 창입니다. 닫고 ‘인트로 만들기’에서 대사 또는 연출 턴을 열어주세요.');
  const candidates=editorFields.filter(f=>!isGenerationRequest(f) && (f.tag==='textarea' || f.contentEditable || f.role==='textbox'));
  if(!candidates.length)issues.push('인트로 편집 창에 읽을 대사·연출 입력이 없습니다. 내용이 있는 턴을 열어주세요.');
  else if(report.includesValues && !candidates.some(f=>typeof f.value==='string' && f.value.trim()))issues.push('대사·연출 내용이 비어 있습니다. 한 문장 이상 입력한 뒤 검사하세요.');
  notes.push('화자와 턴 순서는 실제 자료를 받은 뒤 별도로 검증합니다. 생성 요청 문구를 시작 대사로 취급하지 않습니다.');
 }
 return {readyForReview:issues.length===0,issues,notes};
}
if(typeof module !== 'undefined') module.exports={probeVNFrame,assessVNProbe};
