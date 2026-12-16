"use strict";
// chrome.scripting 주입용 독립 함수: 허용된 세계관·제목 필드만 읽는다.
function captureVNWorldPage(fieldKey = 'premise') {
 const config={premise:{id:'world-setting',scope:'vn-world-only'},title:{id:'about-title',scope:'vn-title-only'}}[fieldKey];
 if(!config)throw new Error('지원하지 않는 VN 필드입니다.');
 const url=new URL(location.href), match=/^\/ko\/vn\/plots\/([^/]+)\/edit\/?$/.exec(url.pathname);
 if(url.origin!=='https://labs.zeta-ai.io' || !match)return {supported:false};
 const field=document.getElementById(config.id);
 const readable=field && ['input','textarea'].includes(field.tagName.toLowerCase()) && !['password','hidden','file'].includes(field.type) && (fieldKey!=='premise' || (field.tagName.toLowerCase()==='textarea' && field.name==='worldSetting')) && field.getClientRects().length>0;
 const value=readable?field.value:null;
 return {supported:true,scope:config.scope,origin:url.origin,path:url.pathname,plotId:match[1],capturedAt:new Date().toISOString(),
  status:!readable?'not-collected':value.trim()?'collected':'empty',value};
}
const WWVNWorld=(()=>{
 function select(results, fieldKey = 'premise') {
  const config={premise:{scope:'vn-world-only',limit:4000,label:'세계관'},title:{scope:'vn-title-only',limit:20,label:'제목'}}[fieldKey];
  if(!config)throw new Error('지원하지 않는 VN 필드입니다.');
  if(!Array.isArray(results))throw new Error('프레임 응답이 잘못되었습니다.');
  const matches=results.filter(frame=>frame.result?.supported===true);
  if(matches.length!==1)throw new Error(`VN 제작 프레임이 ${matches.length}개입니다. 제작 화면과 권한을 확인하세요.`);
  const {result,frameId}=matches[0],match=/^\/ko\/vn\/plots\/([^/]+)\/edit\/?$/.exec(result.path || '');
  if(result.origin!=='https://labs.zeta-ai.io' || !match || match[1]!==result.plotId || result.scope!==config.scope || !Number.isInteger(frameId) || !Number.isFinite(Date.parse(result.capturedAt)))throw new Error('VN 원문 출처가 잘못되었습니다.');
  if(!['collected','empty','not-collected'].includes(result.status))throw new Error(`${config.label} 필드 상태가 잘못되었습니다.`);
  if(result.status==='not-collected') {
   if(result.value!==null)throw new Error(`미수집 ${config.label}에 값이 포함됐습니다.`);
  }else if(typeof result.value!=='string' || result.value.length>config.limit || (Boolean(result.value.trim())!==(result.status==='collected')))throw new Error(`${config.label} 값과 상태가 일치하지 않습니다.`);
  return structuredClone({...result,frameId});
 }
 return {select};
})();
if(typeof module!=='undefined')module.exports={captureVNWorldPage,WWVNWorld};
