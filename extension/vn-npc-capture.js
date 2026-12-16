"use strict";
// 사용자 진단 파일에서 확인한 고유 placeholder 조합만 읽는다. 전역 input 순서에 의존하지 않는다.
function captureVNNPCPage(kind='npc'){
 if(!['npc','player'].includes(kind))throw new Error('지원하지 않는 인물 종류입니다.');
 const url=new URL(location.href),match=/^\/ko\/vn\/plots\/([^/]+)\/edit\/?$/.exec(url.pathname);
 if(url.origin!=='https://labs.zeta-ai.io' || !match)return {supported:false};
 const fields=Array.from(document.querySelectorAll('input[placeholder],textarea[placeholder]')).filter(e=>e.getClientRects().length>0 && !['password','hidden','file'].includes(e.type));
 const placeholders=kind==='npc'?{name:'이름을 입력해 주세요.',shortDescription:'인물의 특징을 담은 짧은 소개를 적어 주세요.',description:'말투, 성격, 버릇처럼 AI가 인물을 표현할 때 참고할 특징을 적어 주세요.'}:{name:'이름을 입력해 주세요.',shortDescription:'캐릭터의 특징이 잘 드러나는 짧은 소개를 적어 주세요.',description:'플레이어가 어떻게 행동하고 대화할지 성격과 목표를 적어 주세요.'};
 const character={};let status='collected';
 for(const [key,placeholder]of Object.entries(placeholders)){
  const candidates=fields.filter(e=>e.getAttribute('placeholder')===placeholder);
  if(candidates.length!==1){status='not-collected';character[key]=null;}else character[key]=candidates[0].value;
 }
 if(status==='collected' && (!character.name.trim() || !character.description.trim()))status='empty';
 return {supported:true,scope:kind==='npc'?'vn-open-npc-editor':'vn-open-player-editor',origin:url.origin,path:url.pathname,plotId:match[1],capturedAt:new Date().toISOString(),registrationState:'unknown',status,character};
}
const WWVNNPC=(()=>{
 function select(results,kind='npc'){
  if(!['npc','player'].includes(kind))throw new Error('지원하지 않는 인물 종류입니다.');
  if(!Array.isArray(results))throw new Error('인물 프레임 응답이 잘못되었습니다.');
  const frames=results.filter(frame=>frame.result?.supported===true);
  if(frames.length!==1)throw new Error('VN 인물 프레임을 하나로 확인할 수 없습니다.');
  const {result,frameId}=frames[0],match=/^\/ko\/vn\/plots\/([^/]+)\/edit\/?$/.exec(result.path || '');
  if(result.origin!=='https://labs.zeta-ai.io' || !match || match[1]!==result.plotId || !Number.isInteger(frameId) || !Number.isFinite(Date.parse(result.capturedAt)) || result.scope!==(kind==='npc'?'vn-open-npc-editor':'vn-open-player-editor') || result.registrationState!=='unknown' || !['collected','empty','not-collected'].includes(result.status) || !result.character)throw new Error('인물 원문 출처·상태를 확인하세요.');
  const limits={name:20,shortDescription:40,description:500};
  for(const [key,max]of Object.entries(limits)){const value=result.character[key];if(result.status==='not-collected' && value===null)continue;if(typeof value!=='string' || value.length>max)throw new Error('인물 원문 형식·길이가 잘못되었습니다.');}
  if(result.status==='collected' && (!result.character.name.trim() || !result.character.description.trim()))throw new Error('인물 이름과 상세 설명을 확인하세요.');
  return structuredClone({...result,frameId});
 }
 function toCharacter(source){
  const c=source.character;
  return {name:c.name,description:c.shortDescription.trim()?`짧은 소개: ${c.shortDescription}\n인물 설명: ${c.description}`:c.description};
 }
 function toPlayerRole(source){const c=source.character;return `이름: ${c.name}\n${c.shortDescription.trim()?`짧은 소개: ${c.shortDescription}\n`:''}성격과 배경: ${c.description}`;}
 return {select,toCharacter,toPlayerRole};
})();
if(typeof module!=='undefined')module.exports={captureVNNPCPage,WWVNNPC};
