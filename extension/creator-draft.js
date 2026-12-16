"use strict";
const WWCreatorDraft=(()=>{
 const KEY='worldweaver.creator-draft.v1';
 const LIMITS={title:200,premise:12000,narrator:4000,opening:6000,'player-role':2000,'player-goal':2000,style:40,runs:40,rounds:40,seed:40,provider:40,model:100};
 function validate(raw){
  if(raw?.format!=='worldweaver.creator-draft' || raw.version!=='1.0' || !raw.fields || !Array.isArray(raw.characters) || raw.characters.length>3 || !Number.isFinite(Date.parse(raw.savedAt)))throw new Error('지원하지 않는 임시 입력 형식입니다.');
  for(const [key,max]of Object.entries(LIMITS))if(typeof raw.fields[key]!=='string' || raw.fields[key].length>max)throw new Error(`임시 입력 ${key}을 확인하세요.`);
  const ids=new Set();for(const c of raw.characters){if(!c || typeof c.id!=='string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(c.id) || ids.has(c.id) || typeof c.name!=='string' || c.name.length>100 || typeof c.description!=='string' || c.description.length>6000)throw new Error('임시 인물 입력을 확인하세요.');ids.add(c.id);}
  if(raw.source!==null && (typeof raw.source!=='object' || Array.isArray(raw.source)))throw new Error('임시 입력 출처가 잘못되었습니다.');
  if(JSON.stringify(raw).length>220000)throw new Error('임시 입력 크기를 초과했습니다.');
  return structuredClone(raw);
 }
 function equivalent(a,b){
  const ordered=value=>Array.isArray(value)?value.map(ordered):value && typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,ordered(value[key])])):value;
  return JSON.stringify(ordered(a))===JSON.stringify(ordered(b));
 }
 return {KEY,LIMITS,validate,equivalent};
})();
if(typeof module!=='undefined')module.exports=WWCreatorDraft;
