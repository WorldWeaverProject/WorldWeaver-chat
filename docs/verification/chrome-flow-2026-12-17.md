# 실제 Chrome 전체 흐름 검증 — 2026-12-17


### 2026-12-17 · E02-T04·T05 · 실제 Chrome 전체 흐름 검증 및 Ollama 403 복구

- 요청: 사용자 대신 실제 Chrome 전체 흐름 검증, 문제 수정, 백로그 기록. 기존 수동 조작 위임 제한은 이번 명시 요청으로 해당 검증에 한해 해소.
- 환경: 실제 Chrome의 설치 확장이0.3.14로 남아 있었음. 기존 확장을 다시 로드해0.3.17 확인. 신규 설치·권한 확대 없이 기존 승인 권한 사용. 창 변경/오프스크린/네이티브 파일창 캐시 오류 시 재관찰 및 화면 좌표/확인된 입력 초점으로 복구.
- 실제 통과: 기존 입력 복원→열린 제타 인트로2턴(문장1+빈1) 읽기→빈 턴 표시/원문 대조→시작 상황 명시 적용→저장 확인→닫고 재열기 복원→파일 없는 비교 전달→선택지2개 읽기/검토→A/B 적용·저장→비교 화면 닫고 재열기/저장 입력 복원→실제 Ollama 실행→결과 파일 다운로드→다운로드 파일을 실제 파일 선택창에서 재불러오기→4개 완료 실행 지도 복원→지도 노드 클릭으로 실행 원문 표시.
- 발견/복구: 첫 Ollama 실행403. 로컬 /api/tags는 Origin 없으면200, 현재 확장 Origin이면403으로 재현. 자동 승인 검토가 지속 OLLAMA_ORIGINS 변경 및 서버 재시작을 명시 승인 부족으로 거절. 사용자에게 범위/재시작 영향을 설명했고 ‘이 확장만 허용하고 Ollama 재시작 승인’ 답변 후 수행.
- 설정 변경: 사용자 OLLAMA_ORIGINS의 기존 값 보존, chrome-extension://ofehoijlpidongflfnjdkjoacjdkgimn 한 항목 추가(기존 값 없음). Ollama 앱/서버 재시작. 같은 Origin의 응답200으로 확인. 모든 확장/모든 웹사이트 허용 와일드카드 및 서버 외부 노출 변경 없음. 참고: https://docs.ollama.com/faq#how-can-i-allow-additional-web-origins-to-access-ollama
- 코드 보완: extension/story-engine.js의403 오류에 요청 출처/OLLAMA_ORIGINS 안내 추가, tests/ollama-errors.cjs 회귀 검사 추가. 실제 성공 실행은 Chrome에 로드된0.3.17 코드로 확인, 추가 오류 안내는 자동 검사로 확인. README에 설치별 확장 출처 허용 주의/원인 설명 추가.
- 실행 결과: qwen3:8b, 선택2개×반복2회×3라운드, 네 실행 모두 complete 및 각6턴, 총24턴(AI20턴). 소요 약40초(모델 재요청 포함). 원문2턴과 제외번호[2]가 결과 출처에 보존. engine.validateResult 통과.
- 근거 파일: Downloads/worldweaver-branch-result.json (53,192bytes), SHA256 a9fdd9dfeb35fcd932a6d6a35024c7ef4ec2552b401636475f71159aa80cd89f. 복사본 output/verification/chrome-flow-live-2026-12-17.json은 git check-ignore로 제외 확인. 개인정보 포함 원문/스크린샷은 Git 문서에 복사하지 않음.
- 품질 한계: AI20턴의 고유 행동2종, 동일 응답 재요청 표시6턴, 경고3턴. 구조/연동/실행 성공을 이야기 품질 성공으로 평가하지 않음. 이번 실제 시나리오는 연결 확인용 설정이라 일반 품질/장르 검증의 근거로 쓰지 않음.
- 검사: ollama-errors, story-engine, flow-transfer 통과. diff/문법 검사 통과. Chrome 실제 확인과 DOM 대역 결과는 분리 기록.
- 남은 작업: 생성 반복/엄격 표현 규칙 품질 개선, 의미 있는 제출 시나리오 검수, 캐릭터 화자/연출형 지원. E02 일반 편집기 및 모든 VN 형식 검증은 아니므로 Epic 전체 완료 체크하지 않음. 사용자에게 추가 버튼별 검증 요청 없음.
