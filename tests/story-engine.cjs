const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const vm = require('node:vm');
const engine = require('../extension/story-engine.js');
const fixture = () => ({ format: 'worldweaver.story-input', version: '1.0',
  plot: { title: '검증용 도서관', premise: '폐관 전 함께 책을 찾는 방문자와 사서.', narrator: '', opening: '마지막 책 한 권이 보이지 않는다.',
    characters: [{ id: 'librarian', name: '사서', description: '책을 지키고 싶다. 비밀표식: BLUE_KEY.' }] },
  player: { role: '방문자', goal: '잃어버린 책 찾기', style: 'skeptical' },
  runs: 3, rounds: 2, seed: 7, provider: { kind: 'mock', model: '' } });
(async () => {
  const input = fixture();
  const original = JSON.stringify(input);
  const result = await engine.runBatch(input);
  assert.equal(result.status, 'complete');
  assert.deepEqual(result.runs.map(r => r.seed), [7, 8, 9]);
  assert.ok(result.runs.every(r => r.turns.length === 4));
  assert.equal(result.runs[0].turns[0].actorId, 'player');
  assert.equal(result.runs[1].turns[0].actorId, 'player');
  assert.equal(JSON.stringify(input), original);
  assert.ok(!engine.prompt(input, { id: 'player' }, []).some(m => m.content.includes('BLUE_KEY')));
  assert.ok(engine.prompt(input, input.plot.characters[0], []).some(m => m.content.includes('BLUE_KEY')));
  const ai = fixture(); ai.provider = { kind: 'ollama', model: 'test-adapter' };
  const prompts = [];
  const generated = await engine.runBatch(ai, { generate: async messages => {
    prompts.push(messages); return { say: '책을 찾아보자.', action: `서가를 살핀다. ${prompts.length}` };
  } });
  assert.equal(generated.status, 'complete');
  assert.equal(JSON.parse(prompts[1][1].content).history.length, 1);
  assert.equal(JSON.parse(prompts[4][1].content).history.length, 0);
  const malformed = await engine.runBatch(ai, { generate: async () => ({}) });
  assert.equal(malformed.status, 'failed');
  assert.equal(malformed.runs.length, 1);
  assert.equal(malformed.runs[0].turns.length, 0);
  const offline = await engine.runBatch(ai, { generate: async () => { throw new Error('offline'); } });
  assert.equal(offline.status, 'failed');
  assert.equal(offline.input.provider.kind, 'ollama');
  const controller = new AbortController();
  const cancelled = await engine.runBatch(ai, { signal: controller.signal, generate: async () => {
    controller.abort(); return { say: '', action: '취소된 행동' };
  } });
  assert.equal(cancelled.status, 'cancelled');
  assert.equal(cancelled.runs[0].turns.length, 0);
  for (const edit of [x => x.runs = 4, x => x.rounds = 0, x => x.plot.characters.push(x.plot.characters[0]),
    x => x.provider.kind = 'unknown', x => x.plot.opening = '', x => x.seed = NaN]) {
    const bad = fixture(); edit(bad); assert.throws(() => engine.validate(bad));
  }
  let sent;
  const turn = await engine.ollama([], { model: 'transport-test', seed: 7, fetchFn: async (url, options) => {
    sent = { url, payload: JSON.parse(options.body) };
    return { ok: true, json: async () => ({ message: { content: JSON.stringify({ say: '확인', action: '기록' }) } }) };
  } });
  assert.equal(sent.url, 'http://127.0.0.1:11434/api/chat');
  assert.equal(sent.payload.stream, false); assert.equal(turn.say, '확인');
  await engine.ollama([], { model: 'qwen3:4b', seed: 7, fetchFn: async (url, options) => {
    assert.equal(JSON.parse(options.body).think, false);
    return { ok: true, json: async () => ({ message: { content: JSON.stringify({ say: '확인', action: '기록' }) } }) };
  } });
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ww-story-'));
  const inputPath = path.join(work, 'input.json'), outputPath = path.join(work, 'output.json');
  fs.writeFileSync(inputPath, JSON.stringify(input));
  const cli = spawnSync(process.execPath, [path.join(__dirname, '../scripts/run-story.cjs'), inputPath, outputPath], { encoding: 'utf8' });
  assert.equal(cli.status, 0, cli.stderr);
  const exported = JSON.parse(fs.readFileSync(outputPath, 'utf8'));
  assert.deepEqual(exported.input, input);
  assert.deepEqual(exported.runs, result.runs);
  const collision = spawnSync(process.execPath, [path.join(__dirname, '../scripts/run-story.cjs'), inputPath, outputPath]);
  assert.equal(collision.status, 1);
  // 관찰한 필드 속성의 DOM 대역. 실제 확장 권한·주입 검증은 별도다.
  const fields = Object.entries({ name: '책방', longDescription: '세계관', narrator: '서술',
    'characters.0.name': '사서', 'characters.0.description': '성격' })
    .map(([name, value]) => ({ name, value, getClientRects: () => [1] }));
  const ctx = { URL, location: { href: 'https://zeta-ai.io/ko/plots/example/edit' }, document: { querySelectorAll: () => fields } };
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, '../extension/creator-capture.js'), 'utf8'), ctx);
  const capture = vm.runInContext('captureCreatorPage()', ctx);
  assert.equal(capture.characters[0].name, '사서');
  assert.equal(capture.plotId, 'example');
  assert.equal(engine.normalizeCapture(capture).opening, '');
  ctx.location.href = 'https://example.com/ko/plots/example/edit';
  assert.throws(() => vm.runInContext('captureCreatorPage()', ctx));
  console.log('PASS: 3회 독립 실행·문맥 누적/초기화·지식 분리·오류/취소·Ollama 요청·입력 파일→CLI 재실행·추출 경계');
})().catch(e => { console.error(e); process.exitCode = 1; });
