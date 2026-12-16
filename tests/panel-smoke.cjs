// 브라우저 설치 검사가 아니다. 실제 엔진과 패널 스크립트 사이의 필드 연결만 검사한다.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const WWExtension = require('../extension/simulation.js');
const elements = new Map();
for (const id of ['run', 'download', 'status', 'events', 'summary', 'copy', 'choice', 'seed', 'replay', 'position', 'scene-title', 'scene-text', 'scene-lines', 'reference', 'previous', 'next', 'restart']) elements.set(`#${id}`, {
  value: id === 'choice' ? 'distribute' : id === 'seed' ? '7' : '',
  disabled: id === 'download', textContent: '', children: [],
  addEventListener(name, handler) { this[name] = handler; },
  replaceChildren() { this.children = []; },
  append(child) { this.children.push(child); }
});
const context = { WWExtension, WWReplay: require('../extension/replay.js'), crypto: require('node:crypto').webcrypto, document: {
  querySelector: selector => elements.get(selector),
  createElement: () => ({ textContent: '' })
} };
vm.runInNewContext(fs.readFileSync(require.resolve('../extension/panel.js'), 'utf8'), context);
(async () => {
  await elements.get('#run').click();
  const rows = elements.get('#events').children;
  assert.ok(rows.length >= 1);
  for (const row of rows) {
    assert.ok(row.textContent.length > 10);
    assert.ok(!row.textContent.includes('undefined'));
  }
  assert.equal(elements.get('#download').disabled, false);
  assert.equal(elements.get('#run').disabled, false);
  assert.ok(elements.get('#summary').textContent.includes('건강 100'));
  assert.equal(elements.get('#previous').disabled, true);
  for (let i = 0; i < 10; i++) elements.get('#next').click();
  assert.equal(elements.get('#scene-title').textContent, '하루가 지난 뒤');
  assert.equal(elements.get('#next').disabled, true);
  elements.get('#restart').click();
  assert.equal(elements.get('#scene-title').textContent, '떠나기 전 · 당신의 선택');
  elements.get('#choice').value = 'reserve';
  await elements.get('#run').click();
  assert.ok(elements.get('#summary').textContent.includes('건강 85'));
  elements.get('#seed').value = '0';
  await elements.get('#run').click();
  assert.equal(elements.get('#download').disabled, true);
  assert.equal(elements.get('#copy').disabled, true);
  assert.equal(elements.get('#events').children.length, 0);
  assert.ok(elements.get('#status').textContent.includes('실행 실패'));
  assert.equal(elements.get('#replay').hidden, true);
  console.log('PASS: 배급·비축 표시 및 실패 후 이전 결과 제거 (DOM 대역 검사)');
})().catch(e => { console.error(e); process.exitCode = 1; });
