"use strict";
// 0.3.24 자유 대화(dialogue: 'free'): 모델이 직접 쓰고, 턴마다 모델 검수를 거친다. 두 번 거절되면 허용된 대화 제안으로 대체한다.
const assert=require('node:assert/strict'),engine=require('../extension/story-engine.js');
const fixture=()=>{const x=structuredClone(require('../examples/story-input-mock.json'));x.provider={kind:'ollama',model:'fixture'};x.runs=2;x.rounds=3;x.dialogue='free';return x;};
(async()=>{
  assert.throws(()=>engine.validate({...fixture(),dialogue:'loose'}),/대화 방식/);
  const original=global.fetch,requests=[];let invent=0,foreign=0;
  global.fetch=async(url,options)=>{
    const body=JSON.parse(options.body),system=body.messages[0].content;requests.push(body);
    let content;
    if(/UNSUPPORTED WORLD FACTS/.test(system)){
      const {candidate,sources}=JSON.parse(body.messages[1].content);
      content=/범인/.test(candidate.say)?{supported:false,issues:['범인이라는 새 인물을 만들었습니다.'],evidence:[]}:{supported:true,issues:[],evidence:[{sourceId:'world',quote:sources.find(s=>s.id==='world').text.slice(0,6)},{sourceId:'world',quote:'원문에 없는 인용 오타'}]};
    } else if(foreign>0){foreign--;content={say:'그家伙는 누군가 else예요.',action:'고개를 젓는다.'};}
    else if(invent>0){invent--;content={say:'범인을 찾았어요.',action:'범인을 가리킨다.'};}
    else content={say:['어제 무슨 일이 있었는지 듣고 싶어요.','그 말은 조금 믿기 어렵네요.','먼저 같이 찾아보면 어떨까요?','왜 지금에서야 말씀하시는 거죠?','저는 아직 판단을 미루고 싶어요.','서가 쪽을 함께 살펴봐요.'][(requests.length+body.options.seed)%6]+` (${requests.length})`,action:`${requests.length}번째 행동을 시도한다.`};
    return {ok:true,json:async()=>({message:{content:JSON.stringify(content)}})};
  };
  try{
    const batch=await engine.runBatch(fixture(),{initialChoice:'함께 찾아볼게요.'});
    assert.equal(batch.status,'complete',JSON.stringify(batch.runs.map(r=>r.error)));
    assert.equal(batch.generation.dialoguePolicy,'free-reviewed-v1');
    assert.equal(batch.generation.groundingPolicy,'model-review-with-bounded-fallback');
    const roleplay=requests.filter(r=>!/UNSUPPORTED/.test(r.messages[0].content)),reviews=requests.filter(r=>/UNSUPPORTED/.test(r.messages[0].content));
    assert.ok(roleplay.every(r=>r.options.temperature===0.8),'자유 대화는 높은 온도');
    assert.ok(reviews.every(r=>r.options.temperature===0),'검수는 온도 0');
    assert.ok(roleplay.every(r=>r.messages.some(m=>/라운드다/.test(m.content))),'라운드별 진행 안내');
    assert.ok(!roleplay.some(r=>/정확히 하나 골라/.test(JSON.stringify(r.messages))),'자유 대화에는 고정 선택지 지시가 없음');
    for(const run of batch.runs){
      for(const t of run.turns.slice(1)){assert.equal(t.grounding.method,'model-review');assert.equal(t.dialogue.policy,'free');assert.equal(t.dialogue.responseOrigin,'model');assert.equal(t.physicalOutcomeVerified,false);}
      assert.equal(run.canonicalFacts.length,2,'AI 대사는 확정 사실이 되지 않음');
    }
    assert.notEqual(batch.runs[0].turns[1].say,batch.runs[1].turns[1].say,'반복 실행(다른 시드)은 다른 대사');

    // 두 번 연속 새 사실을 만들면 실행을 버리지 않고 허용 제안으로 대체하고, 거절 초안을 남긴다.
    requests.length=0;invent=2;
    const fixed=await engine.runBatch({...fixture(),runs:1},{initialChoice:'함께 찾아볼게요.'});
    const run=fixed.runs[0];
    assert.equal(run.status,'complete');
    assert.equal(run.rejectedDrafts.length,2);
    const replaced=run.turns[1];
    assert.equal(replaced.dialogue.responseOrigin,'bounded-fallback');
    assert.equal(replaced.grounding.method,'grounded-dialogue-options');
    assert.ok(!JSON.stringify(run.turns).includes('범인'),'거절된 사실은 기록에 채택되지 않음');
    assert.equal(run.canonicalFacts.length,2);

    // 다른 언어 문자가 섞인 대사는 모델 검수 전에 거절한다.
    foreign=1;const mixed=await engine.runBatch({...fixture(),runs:1},{initialChoice:'함께 찾아볼게요.'});
    assert.match(mixed.runs[0].rejectedDrafts[0].review.issues[0],/다른 언어/);assert.ok(!JSON.stringify(mixed.runs[0].turns).includes('家伙'));

    // 검수 응답이 깨지면 거절로 처리하고, 연결 오류는 그대로 실패로 알린다.
    global.fetch=async(url,options)=>{const system=JSON.parse(options.body).messages[0].content;
      if(/UNSUPPORTED/.test(system))throw new TypeError('fetch failed');
      return {ok:true,json:async()=>({message:{content:JSON.stringify({say:'좋아요.',action:'고개를 끄덕인다.'})}})};};
    const down=await engine.runBatch({...fixture(),runs:1},{initialChoice:'함께 찾아볼게요.'});
    assert.equal(down.runs[0].status,'failed');assert.match(down.runs[0].error,/연결하지 못했습니다/);
    console.log('PASS: 자유 대화 · 시드별 다른 대사 · 모델 검수 · 두 번 거절 시 허용 제안 대체 · 확정 사실 미승격 · 연결 오류 실패 표시');
  }finally{global.fetch=original;}
})().catch(e=>{console.error(e);process.exitCode=1;});
