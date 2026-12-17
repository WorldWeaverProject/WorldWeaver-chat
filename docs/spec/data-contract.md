---
id: SPC-CHAT-003
status: implemented
updated: 2026-12-17
source: [SPC-CHAT-001, EPC-CHAT-002 E03-T01]
---

# 분기 프로젝트 데이터 계약 (worldweaver.project v1.0)

[분기 리허설 명세](branch-rehearsal.md)의 제안 데이터 모델을 실제 파일 계약으로 확정한다. 확장 화면과 CLI가 같은 검증기(`extension/project-engine.js`, `extension/branch-engine.js`, `extension/story-engine.js`)를 쓴다.

## 파일 형식과 버전

| 형식(format) | 버전 | 용도 | 검증기 |
| --- | --- | --- | --- |
| `worldweaver.project` | 1.0 | 스냅샷 + 시나리오 1~3개 (이 문서) | `WWProject.validate` |
| `worldweaver.project-result` | 1.0 | 프로젝트 실행 결과(시나리오별 결과 묶음) | `WWProject.validateResult` |
| `worldweaver.branch-input` | 1.0 | 기존 선택 비교 입력(시나리오 1개) | `WWBranch.validate` |
| `worldweaver.branch-result` | 1.0 | 기존 선택 비교 결과 | `WWBranch.validateResult` |
| `worldweaver.story-input` | 1.0 | 반복 실행 입력(선택 없음) | `WWStory.validate` |

- 모든 검증기는 `format`과 `version`이 정확히 일치할 때만 받는다. 다른 버전은 이유를 표시하고 거부한다.
- **기존 v1.0 파일은 그대로 열린다.** 프로젝트 검증기는 branch-input을 몰래 바꾸지 않고 거부한다. 프로젝트로 바꾸려면 명시 변환(`WWProject.fromBranchInput`, CLI `--convert`, 화면의 ‘이 입력을 프로젝트로 변환’)을 쓴다. 변환본의 시나리오 `s1`은 원래 입력과 같은 실행 입력을 만든다(테스트로 확인).

## 객체와 필드

| 객체 | 위치 | 필드 | 규칙 |
| --- | --- | --- | --- |
| ProjectSnapshot | `project.snapshot` | `id`, `source?`, `plot{title, premise, narrator, characters[]}`, `settings{runs, rounds, seed, provider, dialogue?}` | 인물 1~3명, 반복 1~3회, 라운드 1~8. `dialogue`는 `bounded`(기본, 생략 가능) 또는 `free`(0.3.24, 자유 대화 + 턴마다 모델 검수). 모든 시나리오가 공유하는 세계관·인물·실행 조건 |
| 입력 개정 | `project.revision` | 1 이상의 정수 | 화면에서 프로젝트를 고칠 때마다 1 증가. 결과는 실행 당시 프로젝트 전체(개정 번호 포함)를 복사해 보관 |
| Scenario | `project.scenarios[]` | `id`, `title`, `opening`, `player{role, goal, style}`, `choices[]`, `eventRules[]?` | 1~3개. 시나리오마다 시작 상황·플레이어를 따로 보관 |
| Choice | `scenario.choices[]` | `id`, `action`, `privateIntent?` | 시나리오마다 2~3개. 첫 플레이어 행동으로 고정 기록(`kind: user-choice`). 결과를 강제하지 않음 |
| 승인 사건 | `scenario.eventRules[]` | `id`, `choiceId`, `afterRound`, `requires[]`, `fact` | [승인 사건 명세](approved-events.md). 같은 시나리오의 선택만 참조 |
| 실행 대상 | `project.selectedScenarioIds[]` | 시나리오 ID 목록 | 기본 실행 대상. 비어 있거나 없는 ID면 거부 |
| Run | `branch-result.branches[].batch.runs[]` | `id`(`run_n`), `seed`, `status`, `turns[]`, `events[]`, `canonicalFacts[]`, `rejectedDrafts[]`, `error?` | 상태: complete / failed / cancelled. 시드는 `snapshot.settings.seed + 반복 번호 - 1`로 선택 간 대응 |
| Turn | `run.turns[]` | `id`, `round`, `actorId`, `name`, `say`, `action`, `kind`, `physicalOutcomeVerified: false`, `grounding?`, `dialogue?` | `action`은 시도이며 성공 판정이 아님. 첫 턴은 선택 그대로. `dialogue.policy`(bounded/free)·`dialogue.responseOrigin`(model / bounded-diversity-repair / bounded-fallback)으로 대사 출처를 남김. 자유 대화의 `grounding.method: model-review`는 보장이 아니며 대사는 확정 사실(`canonicalFacts`)이 되지 않음 |
| 이어보기 | `branch-result.continuations[]` | `id`(`c n`), `parent{choiceId, runId, continuationId, lastTurnId, turnCount}`, `choice`, `story`, `batch` | 완료된 Run의 마지막 턴 뒤에서만. 턴 ID는 `c n_` 접두사 |
| SceneSummary | `branch-result.summaries[]` | `id`, `runRef{choiceId, runId, continuationId}`, `title`, `text`, `evidenceTurnIds[]`, `origin: model-summary`, `confirmed: false`, `model` | 근거 턴은 같은 Run에만 있어야 함. 모델 요약이며 확정 상태가 아님(E05-T02) |
| VisualVariant | (예약) | `id`, `sceneId`, `evidenceTurnIds`, `prompt`, `baseModel`, `lora{id, strength}`, `seed`, `options`, `status`, `image{path, sha256}` | **예약만 함, 미구현**(E07·E08). 아래 이미지 저장 방식 참고 |

ID 규칙: 스냅샷·시나리오·선택·사건 ID는 `[a-zA-Z0-9_-]{1,80}`이고, 같은 종류 안에서 중복을 허용하지 않는다. 승인 사건 ID는 시나리오 안에서 유일하다.

## 상태

| 범위 | 상태 | 의미 |
| --- | --- | --- |
| 프로젝트 실행 큐 `result.queue[]` | waiting → running → complete / failed / cancelled | 시나리오 단위 순차 실행. 끝난 결과에는 waiting·running이 남지 않음 |
| 시작하지 않은 시나리오 | cancelled + `reason` | 사용자 중단 또는 앞선 시나리오 실패로 시작하지 않은 항목. 결과(`scenarios[]`)는 없음 |
| Run / batch / 결과 | complete / failed / cancelled | 실패·취소한 Run의 완료된 턴은 보존하고, 완료로 표시하지 않음 |

## 참조 검사 (거부 조건)

- 잘못된 format·version, revision 누락.
- 시나리오·선택·승인 사건 ID 중복, 시나리오 수 0개 또는 4개 이상, 선택 1개 또는 4개 이상.
- `selectedScenarioIds`·실행 큐·결과가 없는 시나리오를 가리킴.
- 승인 사건이 다른 시나리오나 없는 선택을 가리키거나, 선행 사건이 같은·미래 라운드에 있음.
- 결과의 실행 입력이 결과에 담긴 프로젝트 개정본과 다름(편집 후 결과 섞기 방지), 큐 상태와 결과 상태가 다름.
- 요약 근거 턴이 다른 Run에 있음(E05-T02).

정상 예제: [`examples/project-two-scenarios.json`](../../examples/project-two-scenarios.json). 오류 예제: [`examples/invalid/`](../../examples/invalid) (잘못된 버전, 시나리오 ID 중복, 선택 ID 중복, 끊어진 시나리오 참조, 승인 사건의 선택 참조 오류). 검사: `tests/project-contract.cjs`.

## 이미지 저장 방식 (결정)

- 결과 JSON에 이미지 바이트를 넣지 않는다. `VisualVariant.image`에 결과 파일 기준 상대 경로와 SHA-256을 기록한다.
- 내보낼 때는 결과 JSON과 이미지 파일을 같은 폴더(또는 압축 파일)로 묶는다. 다시 열 때 경로가 없거나 해시가 다르면 ‘이미지 누락’으로 표시하고, 이야기 기록은 그대로 연다.
- LoRA·기본 모델 가중치는 결과 묶음에 넣지 않는다. 모델 이름과 LoRA ID·강도만 기록한다.

## 실행량

`역할극 슬롯 = 시나리오별 선택 수의 합 × 반복 × 라운드 × (인물 수 + 1)`. 첫 선택은 사용자가 고정하므로 모델 호출은 `슬롯 − 선택 수 × 반복`이다. 요약 호출은 Run마다 1회로 따로 더한다. 반복 응답 재요청과 설정 검증 재작성으로 실제 호출은 늘 수 있다. `WWProject.estimate`가 계산한다.

## 변경 이력

| 날짜 | 내용 |
| --- | --- |
| 2026-12-17 | v1.0 확정: 스냅샷·시나리오·선택·Run·Turn·요약·VisualVariant(예약), 버전·ID·참조·상태 규칙, 이미지 저장 방식 결정 |
