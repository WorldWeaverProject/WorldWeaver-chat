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
  AbortController, Blob, structuredClone, setTimeout, clearTimeout,
  URL: { createObjectURL: value => { blobs.push(value); return 'blob:test'; }, revokeObjectURL: () => {} },
  document: { getElementById: id => elements.get(id), createElement: () => new Element(), querySelectorAll: () => [...elements.values()] }
};

ctx.window={addEventListener:()=>{}};
vm.createContext(ctx);
for(const match of fs.readFileSync(require.resolve('../extension/creator.html'),'utf8').matchAll(/<script src="([^"]+)"/g))vm.runInContext(fs.readFileSync(require.resolve('../extension/'+match[1]),'utf8'),ctx,{filename:match[1]});
assert.equal(typeof elements.get('capture-vn-intro').handlers.click,'function');assert.equal(typeof elements.get('apply-vn-intro').handlers.click,'function');assert.equal(typeof ctx.WWClearIntroReview,'function');
console.log('PASS: 실제 creator HTML 스크립트 순서 초기화·인트로 읽기/적용 버튼 연결');
