"use strict";
// chrome.scripting으로 주입할 읽기 전용 함수. 바깥 스코프에 의존하지 않는다.
function captureCreatorPage() {
  const url = new URL(location.href);
  if (url.origin !== 'https://zeta-ai.io' || !/^\/ko\/plots\/[^/]+\/edit\/?$/.test(url.pathname)) {
    throw new Error('제타의 자기 플롯 편집 화면에서 실행하세요.');
  }
  const fields = Array.from(document.querySelectorAll('input[name],textarea[name]'))
    .filter(e => e.getClientRects().length > 0);
  const value = name => fields.find(e => e.name === name)?.value ?? null;
  const characters = [];
  for (const field of fields) {
    const match = /^characters\.(\d+)\.name$/.exec(field.name);
    if (match) characters.push({ id: `character_${match[1]}`, name: field.value,
      description: value(`characters.${match[1]}.description`) || '' });
  }
  return { plotId: url.pathname.split('/')[3], capturedAt: new Date().toISOString(),
    title: value('name'), premise: value('longDescription'), narrator: value('narrator'), characters,
    scope: 'visible-prompt-fields', warnings: [
      '에피소드·설정집·스타일·플러그인은 이 가져오기에 포함되지 않습니다.',
      '내레이터가 안 보이면 고급 설정을 펼치고 다시 가져오세요.',
      '미저장 편집값일 수 있습니다. 실행 전에 내용을 확인하세요.'
    ] };
}
if (typeof module !== 'undefined') module.exports = { captureCreatorPage };
