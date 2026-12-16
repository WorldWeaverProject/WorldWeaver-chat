"use strict";
function captureVNChoicesPage(){
 const url=new URL(location.href),match=/^\/ko\/vn\/plots\/([^/]+)\/edit\/?$/.exec(url.pathname);
 if(url.origin!=='https://labs.zeta-ai.io' || !match)return {supported:false};
 const visible=e=>e.getClientRects().length>0;
 const placeholder='예) *그의 말에 기쁜 듯 살짝 웃으며, 눈을 마주본다.* 고마워, 나도 즐거웠어';
 const fields=Array.from(document.querySelectorAll('textarea[placeholder]')).filter(e=>visible(e) && e.getAttribute('placeholder')===placeholder);
 const choices=fields.map(e=>{
  let index=null;
  for(let parent=e.parentElement;parent;parent=parent.parentElement){
   const labels=[...(parent.innerText || '').matchAll(/(?:^|\n)선택지\s+([1-4])(?=\n|$)/g)];
   if(labels.length===1){index=Number(labels[0][1]);break;}
  }
  return {index,action:e.value};
 });
 const sections=[...new Set(fields.map(e=>e.closest('section')).filter(Boolean))];
 const totals=sections.map(e=>Number(/선택지\s*(\d+)\s*\/\s*4/.exec(e.innerText || '')?.[1] || 0));
 return {supported:true,scope:'vn-visible-choices',origin:url.origin,path:url.pathname,plotId:match[1],capturedAt:new Date().toISOString(),total:totals.length===1?totals[0]:0,choices};
}
const WWVNChoices={select(results){
 const frames=Array.isArray(results)?results.filter(f=>f.result?.supported===true):[];
 if(frames.length!==1)throw new Error('VN 선택지 프레임을 하나로 확인할 수 없습니다.');
 const {result:r,frameId}=frames[0],match=/^\/ko\/vn\/plots\/([^/]+)\/edit\/?$/.exec(r.path || '');
 if(r.scope!=='vn-visible-choices' || r.origin!=='https://labs.zeta-ai.io' || !match || match[1]!==r.plotId || !Number.isInteger(frameId) || !Number.isFinite(Date.parse(r.capturedAt)))throw new Error('선택지 출처를 확인할 수 없습니다.');
 if(!Number.isInteger(r.total) || r.total<2 || r.total>4 || !Array.isArray(r.choices) || r.choices.length!==r.total)throw new Error('인트로 탭에서 선택지 2~4개를 모두 펼쳐주세요.');
 const choices=[...r.choices].sort((a,b)=>a.index-b.index);
 if(choices.some((c,i)=>c.index!==i+1 || typeof c.action!=='string' || !c.action.trim() || c.action.length>100))throw new Error('선택지 번호와 원문을 확인하세요. 빈 항목·중복 번호는 적용하지 않습니다.');
 if(new Set(choices.map(c=>c.action.trim())).size!==choices.length)throw new Error('서로 다른 선택지 문장이 필요합니다.');
 return structuredClone({...r,choices,frameId});
}};
if(typeof module!=='undefined')module.exports={captureVNChoicesPage,WWVNChoices};
