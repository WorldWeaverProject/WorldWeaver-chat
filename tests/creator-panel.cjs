const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const engine = require('../extension/story-engine.js');
class Element {
  constructor() { this.value = ''; this.children = []; this.disabled = false; this.handlers = {}; }
  append(...items) { this.children.push(...items); }
  replaceChildren() { this.children = []; }
  addEventListener(name, fn) { this.handlers[name] = fn; }
  remove() {}
  click() { return this.handlers.click?.(); }
}
const ids = [...fs.readFileSync(require.resolve('../extension/creator.html'), 'utf8').matchAll(/id="([^"]+)"/g)].map(m => m[1]);
const elements = new Map(ids.map(id => [id, new Element()]));
const blobs = [];
const ctx = {
  WWStory: engine, AbortController, Blob, setTimeout: fn => fn(),
  URL: { createObjectURL: value => { blobs.push(value); return 'blob:test'; }, revokeObjectURL: () => {} },
  document: { getElementById: id => elements.get(id), createElement: () => new Element(), querySelectorAll: () => [...elements.values()] }
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(require.resolve('../extension/creator.js'), 'utf8'), ctx);
(async () => {
  const example = require('../examples/story-input-mock.json');
  await elements.get('input-file').handlers.change({ target: { files: [{ size: 1000, text: async () => JSON.stringify(example) }], value: 'fixture' } });
  await elements.get('run-batch').click();
  assert.ok(elements.get('run-status').textContent.includes('2/2'));
  assert.equal(elements.get('results').children.length, 2);
  assert.equal(elements.get('export-batch').disabled, false);
  elements.get('export-input').click();
  const exported = JSON.parse(await blobs[0].text());
  assert.deepEqual(exported.plot.characters, example.plot.characters);
  assert.equal(exported.rounds, 3);
  assert.ok(elements.get('export-input-status').textContent.includes('다운로드를 요청'));
  const count=blobs.length;elements.get('opening').value='';elements.get('player-goal').value='';
  elements.get('export-input').click();assert.equal(blobs.length,count);
  assert.ok(elements.get('export-input-status').textContent.includes('시작 상황·에피소드'));
  assert.ok(elements.get('export-input-status').textContent.includes('가상 플레이어의 목표'));
  elements.get('opening').value=example.plot.opening;elements.get('player-goal').value=example.player.goal;
  elements.get('runs').value='99';elements.get('export-input').click();assert.equal(blobs.length,count);assert.ok(elements.get('export-input-status').textContent.includes('반복 수'));
  elements.get('runs').value=String(example.runs);elements.get('export-input').click();assert.equal(blobs.length,count+1);

  await elements.get('capture').click();
  assert.ok(elements.get('capture-status').textContent.includes('가져오기 실패'));
  assert.equal(elements.get('run-batch').disabled, false);
  console.log('PASS: 입력 파일 불러오기→2회 테스트→결과 표시→엔진 입력 재저장 (DOM 대역)');
})().catch(e => { console.error(e); process.exitCode = 1; });
