# WorldWeaver-chat 문서

기준일: 2026-12-16. 새 기획 초안이며 구현 완료 보고서가 아니다.

| 문서 | 역할 |
| --- | --- |
| [기획서](design/branch-rehearsal.md) | 누구의 어떤 선택을 돕고 무엇을 만드는가 |
| [구현 기능 목록](features.md) | 기능 8개와 Epic 연결 |
| [Epic·Task 실행 백로그](epic/implementation-backlog.md) | Epic 11개·Task 44개, 선행 조건과 검증 기준 |
| [구현 명세 초안](spec/branch-rehearsal.md) | 데이터·실행·화면 경계와 검증 조건 |
| [이전 작업 개요](epic/branch-rehearsal.md) | 최초 큰 작업표; 체크 상태는 실행 백로그에서 관리 |
| [진행 상태](PROGRESS.md) | 기존 구현과 새 기획의 차이, 확인할 사항 |

기존 `WorldWeaver-game/WorldWeaverGame/docs`의 design/spec/epic 구성을 참고했다. 수치와 사용자 경험의 기준은 기획서에 두고, 구현 명세와 작업 목록에서 참조한다. 새 제안은 초안으로 표시하고 실제 검증 전에는 완료로 기록하지 않는다.

2026-12-17: 소스와 Git 이력을 이 `WorldWeaver-chat`으로 옮겨 문서와 통합했다. 문서 충돌을 확인하고 덮어쓰기 없이 합쳤다. 이전 경로에는 과거 문서 사본만 남았으며 현재 작업 기준이 아니다. 새 변경은 아직 커밋·푸시하지 않았다.

작업 보고는 Epic·Task ID를 시작 전에 안내하고, 작업 종료 후 `epic/implementation-backlog.md`의 수행 기록에 변경·검증·남은 작업을 남긴다. 체크는 전체 완료 조건을 만족한 경우에만 한다.
