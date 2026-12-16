"use strict";
// 실제 진단으로 확인한 열린 인트로 편집 창의 내레이터 대화형 턴을 순서대로 읽는다.
function captureVNIntroPage(){
 const url=new URL(location.href),match=/^\/ko\/vn\/plots\/([^/]+)\/edit\/?$/.exec(url.pathname);
 if(url.origin!=='https://labs.zeta-ai.io' || !match)return {supported:false};
 const visible=e=>e.getClientRects().length>0;
 const dialogs=Array.from(document.querySelectorAll('[role="dialog"]')).filter(visible);
 const result={supported:true,scope:'vn-intro-narrator-turns',origin:url.origin,path:url.pathname,plotId:match[1],capturedAt:new Date().toISOString(),status:'not-collected',total:null,turns:[]};
 if(dialogs.length!==1)return result;
 const dialog=dialogs[0],count=/(?:대사 추가\s*|턴 추가\s*\(?)(\d+)\s*\/\s*50/.exec(dialog.innerText || '');result.total=count?Number(count[1]):null;
 if(Array.from(dialog.querySelectorAll('textarea')).some(e=>visible(e) && e.getAttribute('placeholder')?.startsWith('첫 장면의 상황, 분위기, 전개를 적어 주세요.'))){result.status='generation-request';return result;}
 const fields=Array.from(dialog.querySelectorAll('textarea')).filter(e=>visible(e) && e.getAttribute('placeholder')==='대사 또는 행동을 입력하세요');
 if(!Number.isInteger(result.total) || result.total<1 || result.total>50 || fields.length!==result.total){result.status='incomplete-turns';return result;}
 for(const field of fields){
  const panel=field.closest('[role="tabpanel"]'),lines=(panel?.innerText || '').split('\n').map(s=>s.trim()).filter(Boolean);
  const narrator=panel && dialog.contains(panel) && /-content-dialogue$/.test(panel.id || '') && lines.at(-1)==='내레이터' && lines.every(s=>['배경 추가','변화 없음','내레이터'].includes(s));
  let index=null;for(let parent=field.parentElement;parent && parent!==dialog;parent=parent.parentElement){const number=/^#\s*(\d+)(?:\n|$)/.exec((parent.innerText || '').trim());if(number){index=Number(number[1]);break;}}
  if(!narrator || !index){result.status='unsupported-speaker';return result;}
  result.turns.push({index,speaker:'내레이터',kind:'dialogue',text:field.value});
 }
 result.status='collected';return result;
}
const WWVNIntro={select(results){
 const frames=Array.isArray(results)?results.filter(f=>f.result?.supported===true):[];if(frames.length!==1)throw new Error('VN 인트로 프레임을 하나로 확인할 수 없습니다.');
 const {result:r,frameId}=frames[0],match=/^\/ko\/vn\/plots\/([^/]+)\/edit\/?$/.exec(r.path || '');
 if(r.scope!=='vn-intro-narrator-turns' || r.origin!=='https://labs.zeta-ai.io' || !match || match[1]!==r.plotId || !Number.isInteger(frameId) || !Number.isFinite(Date.parse(r.capturedAt)))throw new Error('인트로 출처를 확인할 수 없습니다.');
 const messages={'not-collected':'제타 인트로의 턴 편집 창을 열어주세요.','generation-request':'생성 요청 창은 읽지 않습니다. 턴 편집 창을 열어주세요.','incomplete-turns':`전체 ${r.total ?? '미확인'}개 턴 중 입력을 모두 읽지 못했습니다. 부분 적용하지 않고 기존 시작 상황을 유지합니다.`,'unsupported-speaker':'일부 턴의 화자·번호·대화형 구조를 확인하지 못했습니다. 현재는 내레이터 대화형만 지원하며 일부 턴을 생략하지 않습니다.'};
 if(r.status!=='collected')throw new Error(messages[r.status] || '인트로 상태가 잘못되었습니다.');
 if(!Number.isInteger(r.total) || r.total<1 || r.total>50 || !Array.isArray(r.turns) || r.turns.length!==r.total)throw new Error('인트로 전체 턴 수가 일치하지 않습니다.');
 let length=0;for(const [i,t]of r.turns.entries()){
  if(!t || t.index!==i+1 || t.speaker!=='내레이터' || t.kind!=='dialogue' || typeof t.text!=='string' || t.text.length>3000)throw new Error('인트로 원문·화자·턴 순서를 확인하세요.');length+=t.text.length;
 }
 if(length>3000)throw new Error('인트로 전체 원문이 3,000자를 초과했습니다.');
 if(!r.turns.some(t=>t.text.trim()))throw new Error('모든 인트로 턴이 비어 있습니다. 기존 시작 상황을 유지합니다.');
 return structuredClone({...r,frameId});
},opening(source){
 const active=source.turns.filter(t=>t.text.trim());
 const value=active.length===1?active[0].text:active.map(t=>`[#${t.index} · ${t.speaker}]\n${t.text}`).join('\n\n');
 if(value.length>6000)throw new Error('시작 상황 길이를 초과했습니다.');return value;
},preview(source){return source.turns.map(t=>`#${t.index} · ${t.speaker}${t.text.trim()?'':' · 빈 턴: 적용 시 제외'}\n${t.text}`).join('\n\n');}
};
if(typeof module!=='undefined')module.exports={captureVNIntroPage,WWVNIntro};
