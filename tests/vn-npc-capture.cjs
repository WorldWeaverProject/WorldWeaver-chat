"use strict";
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{WWVNNPC}=require('../extension/vn-npc-capture.js');
const code=fs.readFileSync(require.resolve('../extension/vn-npc-capture.js'),'utf8');
const field=(placeholder,value)=>({value,type:'text',getClientRects:()=>[1],getAttribute:()=>placeholder});
const fields=()=>[field('나만의 독창적인 세계관을 직접 써주세요','세계관'),field(null,'x'),field('이름을 입력해 주세요.','미나'),field('인물의 특징을 담은 짧은 소개를 적어 주세요.','책을 좋아하는 사서'),field('말투, 성격, 버릇처럼 AI가 인물을 표현할 때 참고할 특징을 적어 주세요.','침착하며 책을 지키려 한다.'),field('예) 외출복, 파자마','유니폼'),field('예) 빨간색 플리츠 스커트. 학교 갈 때 입는다.','의상 설명')];
function capture(list){const ctx={URL,location:{href:'https://labs.zeta-ai.io/ko/vn/plots/test/edit'},document:{querySelectorAll:()=>list}};vm.createContext(ctx);vm.runInContext(code,ctx);return vm.runInContext('captureVNNPCPage()',ctx);}
const raw=capture(fields());assert.equal(raw.status,'collected');assert.equal(raw.character.name,'미나');assert.ok(!JSON.stringify(raw.character).includes('유니폼'));assert.ok(!JSON.stringify(raw.character).includes('세계관'));
const selected=WWVNNPC.select([{frameId:2,result:raw}]);assert.ok(WWVNNPC.toCharacter(selected).description.includes('짧은 소개: 책을 좋아하는 사서'));
const empty=fields();empty[2].value='';assert.equal(capture(empty).status,'empty');
const player=fields();player[4]=field('플레이어가 어떻게 행동하고 대화할지 성격과 목표를 적어 주세요.','플레이어');assert.equal(capture(player).status,'not-collected');
const ambiguous=fields();ambiguous.push(field('이름을 입력해 주세요.','다른 이름'));assert.equal(capture(ambiguous).status,'not-collected');
const bad=structuredClone(raw);bad.character.description='x'.repeat(501);assert.throws(()=>WWVNNPC.select([{frameId:1,result:bad}]));assert.throws(()=>WWVNNPC.select([{frameId:1,result:raw},{frameId:2,result:raw}]));
console.log('PASS: NPC 고유 필드·의상/플레이어/모호한 이름 제외·빈 값·출처/길이·짧은 설명 보존');

const playerFields=fields();playerFields[3]=field('캐릭터의 특징이 잘 드러나는 짧은 소개를 적어 주세요.','조용한 방문자');playerFields[4]=field('플레이어가 어떻게 행동하고 대화할지 성격과 목표를 적어 주세요.','잃어버린 책을 찾고 싶다.');
const playerContext={URL,location:{href:'https://labs.zeta-ai.io/ko/vn/plots/test/edit'},document:{querySelectorAll:()=>playerFields}};vm.createContext(playerContext);vm.runInContext(code,playerContext);const playerRaw=vm.runInContext("captureVNNPCPage('player')",playerContext);assert.equal(playerRaw.status,'collected');assert.equal(playerRaw.scope,'vn-open-player-editor');const selectedPlayer=WWVNNPC.select([{frameId:3,result:playerRaw}],'player');assert.ok(WWVNNPC.toPlayerRole(selectedPlayer).includes('조용한 방문자'));assert.throws(()=>WWVNNPC.select([{frameId:3,result:playerRaw}]));assert.throws(()=>WWVNNPC.select([{frameId:3,result:raw}],'player'));
console.log('PASS: 플레이어블 전용 조합·NPC와 범위 분리·역할 원문 변환');
