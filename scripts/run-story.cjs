// 내보낸 입력을 같은 서사 실행기로 다시 돌린다. Node.js 22 이상.
const fs = require('node:fs');
const path = require('node:path');
const engine = require('../extension/story-engine.js');
(async () => {
  const [, , inputPath, outputPath] = process.argv;
  if (!inputPath || !outputPath) throw new Error('사용법: node scripts/run-story.cjs 입력.json 결과.json');
  if (path.resolve(inputPath) === path.resolve(outputPath)) throw new Error('입력 파일과 결과 파일은 달라야 합니다.');
  const input = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
  engine.validate(input);
  if (fs.existsSync(outputPath)) throw new Error('결과 경로에 파일이 이미 있습니다. 새 이름을 사용하세요.');
  const result = await engine.runBatch(input, { onProgress: p => process.stderr.write(`${p.calls}/${p.total}\n`) });
  fs.writeFileSync(outputPath, JSON.stringify(result, null, 2), { flag: 'wx' });
  console.log(`저장: ${outputPath} · ${result.status}`);
  if (result.status !== 'complete') process.exitCode = 1;
})().catch(error => { console.error(error.message); process.exitCode = 1; });
