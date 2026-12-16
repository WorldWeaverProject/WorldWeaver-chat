# E05-T05 첫 전체 흐름 검수 기록 — 2026-12-17

완료 조건: 실제 가져오기 → 선택 둘 실행 → 지도 → 원문 → 텍스트 저장·재열기 성공.

## 1. 실제 Chrome에서 확인한 흐름 (확장 0.3.17)

[실제 Chrome 전체 흐름 검증](chrome-flow-2026-12-17.md)에 기록했다. 요약하면 다음과 같다.

| 단계 | 결과 | 근거 |
| --- | --- | --- |
| 실제 가져오기 | 제타 VN 인트로 2턴(문장 1 + 빈 1) 읽기 → 원문 대조 → 시작 상황 적용, 선택지 2개 읽기 → A/B 적용 | 실제 Chrome 화면 |
| 선택 둘 실행 | qwen3:8b, 선택 2개 × 반복 2회 × 3라운드, 4개 실행 모두 complete(24턴) | 결과 파일 SHA-256 `a9fdd9df…cd89f` |
| 지도 → 원문 | 결과 파일을 파일 선택창으로 다시 불러와 4개 실행 지도 복원, 노드를 눌러 실행 원문 표시 | 실제 Chrome 화면 |
| 텍스트 저장·재열기 | 결과 다운로드 → 같은 화면에서 다시 열기 | 실제 Chrome 화면 |

## 2. 이번에 추가한 기능의 확인 (0.3.21~0.3.23)

| 기능 | 확인 방법 | 결과 |
| --- | --- | --- |
| 0.3.17 실제 결과를 현재 검증기·지도로 열기(이전 결과 호환, 큐 없음) | `node scripts/show-map.cjs output/verification/chrome-flow-live-2026-12-17.json` | 통과: 노드 35·간선 34(대안 6·연속 28), 완료 실행 끝은 ‘지정 라운드 종료 · 결말 판정 아님’ |
| 실제 qwen3:8b 결과의 지도·필터 | `show-map.cjs output/verification/e04-t05-live.json --choice avoid` | 통과 |
| 실패한 실제 결과(설정 검증 재거절)의 지도 | `show-map.cjs output/verification/quality-mystery-before.json --status incomplete` | 실패 실행은 ‘실패 · 미완결’과 오류 이유, 시작하지 않은 선택은 ‘실행하지 않음’으로 표시. 결말 표시 없음 |
| 실제 qwen3:8b 장면 요약 | `show-map.cjs output/verification/e04-t05-live.json --summarize output/verification/e05-t02-summaries.json` | 실행 4개 요약 모두 채택(약 10초). 근거 턴은 모두 같은 실행의 턴. 파일 39,514 bytes, SHA-256 `369b53b6…6824` |
| 지도 접기·필터·상세·요약 근거 이동 | `tests/map-panel.cjs`(실제 HTML 스크립트 순서, DOM 대역) | 통과 |
| 시나리오 편집·프로젝트 실행·저장/재열기 | `tests/scenario-panel.cjs`(DOM 대역), `scripts/run-project.cjs`(Mock) | 통과 |

## 판정

- 완료 조건의 흐름 자체는 0.3.17에서 실제 Chrome으로 통과했다.
- 0.3.21~0.3.23에서 추가한 시나리오 편집, 지도 필터·접기, 장면 요약, 상세 표시는 실제 Chrome 화면에서 아직 눌러 보지 않았다. 그래서 **E05-T05는 미체크(실제 Chrome 검수 대기)**로 둔다. 선행 Task인 E02-T04와 E09-T01도 아직 체크되지 않았다.
- 실제 Chrome 재확인 순서: 확장 새로고침(0.3.23 표시) → 비교 화면에서 저장한 결과 열기 → 선택·상태 필터 바꾸기 → 실행 접기 → ‘이 실행 장면 요약 만들기’ → 근거 버튼으로 원문 이동 → 결과 저장·다시 열기.
