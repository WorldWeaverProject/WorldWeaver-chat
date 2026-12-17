# WorldWeaver · 플롯 리허설

> **같은 시작, 다른 선택.** 제타 크리에이터가 자기 플롯에서 "플레이어가 A를 하면? B를 하면?"을 여러 번 돌려 보고, 결과를 분기 지도로 비교하는 Chrome 확장입니다.

스캐터랩 사전과제(제타를 더 재미있게 만드는 Chrome 확장) 제출물입니다.

## 왜 만들었나

크리에이터는 세계관·캐릭터·인트로·선택지를 쓰지만, 플레이어가 각 선택을 골랐을 때 이야기가 실제로 어떻게 흘러가는지는 직접 여러 번 플레이해 봐야 알 수 있습니다. 이 확장은 그 반복을 자동화합니다.

1. 제타 VN 제작 화면에서 설정과 **선택지**를 그대로 읽어 옵니다.
2. 같은 시작 상황에서 선택지마다 가상 플레이어와 등장인물이 번갈아 행동하는 역할극을 여러 번 실행합니다.
3. 결과를 **분기 지도**로 나란히 놓고, 노드를 눌러 실제 대사·행동 원문을 확인합니다.

목표는 이야기를 대신 써 주는 것이 아니라, 크리에이터가 **"이 선택은 갈등이 살아나네" / "이 선택은 전개가 밋밋하니 설정을 고쳐야겠다"**를 빠르게 판단하도록 돕는 것입니다. 더 재미있는 선택지를 만드는 것이 결국 플레이어의 재미로 이어진다고 보았습니다.

실제로 이렇게 썼습니다. 예제 로맨스 플롯을 돌려 보니 '회피' 선택에서 동생 인물의 경계심이 장면을 만들지 못하고 같은 말만 되풀이했습니다. 동생이 그날 본 일을 설정에 한 문장 더하고 같은 시드로 다시 돌리자, 동생이 방문자를 추궁하는 장면이 생겼습니다. → [시연 사례](docs/demo-case.md)

## 바로 보기 (Ollama 없이)

실제 qwen3:8b로 만든 결과 파일을 함께 넣어 두었습니다. 설치 없이 먼저 보려면 아래 분기 지도 그림(`examples/demo/after.json`을 그린 SVG)을 보세요.

![시연 사례(수정 후) 분기 플로차트: 시작 상황 → 선택 A/B → 반복 실행 2개씩 → 라운드 상자와 작성자 승인 사건 → 지정 라운드 종료](docs/images/demo-map.svg)

확장만 설치하면 Ollama 없이 같은 지도와 원문을 화면에서 볼 수 있습니다.

1. 아래 [설치](#설치)의 **1. 확장 로드**만 합니다. Ollama는 필요 없습니다.
2. Chrome 주소창에 `chrome-extension://<확장 ID>/branch.html`을 엽니다(확장 ID는 `chrome://extensions`에 표시됩니다).
3. **입력 또는 저장한 비교 결과**에서 `examples/demo/before.json`을 고릅니다. 고친 뒤 결과는 `examples/demo/after.json`입니다.
4. 분기 지도(플로차트)에서 상자를 눌러 해당 실행·턴의 원문을 읽습니다. **보기 → 목록 보기**로 바꾸면 턴 목록과 이어보기 버튼이 나오고, **SVG로 저장**으로 지도를 그림 파일로 받을 수 있습니다. ⚠는 반복 경고, "모델 검수"는 보장이 아니라는 표시입니다.

두 파일의 차이는 인물 설정 두 문장뿐입니다. 무엇을 발견하고 고쳤는지는 [시연 사례](docs/demo-case.md)에 있습니다.

## 주요 기능

| 기능 | 설명 |
| --- | --- |
| 제타 VN 설정 가져오기 | 세계관·제목·등장인물·플레이어블 캐릭터·인트로(여러 내레이터 턴)·선택지를 읽고, **원문을 확인한 뒤** 명시적으로 적용 |
| 선택별 반복 실행 | 선택 2~3개 × 반복 1~3회 × 라운드 1~8. 선택마다 독립된 기록, 대응 시드, 취소·실패 보존 |
| 분기 지도 | 위→아래 플로차트(시작 → 선택 → 반복 실행 → 라운드 상자 → 끝). 대안·연속·이어보기(점선) 화살표를 구분하고 실패는 미완결로 표시. 상자를 누르면 원문, SVG로 저장. 목록 보기도 유지 |
| 관심 가지 이어보기 | 마음에 드는 실행의 끝에서 다음 선택을 넣어 더 진행. 부모 기록을 문맥으로 이어받고, 자식 가지는 부모 아래에 표시(최대 3단계) |
| 작성자 승인 사건 | "선택 A의 2라운드 뒤에는 이 사건이 일어난다"처럼 작성자가 허용한 결과만 확정 사실로 반영 |
| 대화 방식 | **제한 대화**(기본): 선택에 근거한 대화 후보 중에서 고르고, 반복 실행마다 후보 순서를 시드별로 바꿉니다. **자유 대화**: 모델이 직접 쓰고 턴마다 모델 검수를 거칩니다. 두 번 거절되면 허용 후보로 대체합니다. 어느 쪽이든 AI 대사는 확정 사실이 되지 않습니다 |
| 시나리오 프로젝트 | 같은 플롯에서 시작 상황이 다른 시나리오 1~3개를 만들고 고른 것만 실행 |
| 장면 요약·지도 필터 | 실행마다 모델 요약(근거 턴 링크, 확정 아님), 선택·상태별 필터와 접기 |
| 저장·재실행 | 입력·결과 JSON 저장/불러오기, 같은 실행기를 Node CLI로 재실행 |

AI는 **로컬 Ollama**(기본 `qwen3:8b`)를 사용합니다. 설정이 외부 서버로 나가지 않습니다.

## 설치

### 1. 확장 로드

1. 이 저장소를 내려받습니다.
2. Chrome에서 `chrome://extensions`를 열고 **개발자 모드**를 켭니다.
3. **압축해제된 확장 프로그램을 로드합니다** → 저장소의 `extension` 폴더를 선택합니다.
4. 표시된 **확장 ID**를 복사해 둡니다(다음 단계에서 필요).

### 2. Ollama 준비

1. [Ollama](https://ollama.com/download)를 설치하고 모델을 받습니다.

   ```powershell
   ollama pull qwen3:8b
   ```

2. 확장에서 로컬 Ollama를 호출할 수 있도록 확장 출처를 허용하고 **Ollama를 재시작**합니다. 허용하지 않으면 요청이 `403`으로 거절됩니다.

   ```powershell
   # Windows (PowerShell). <확장 ID>를 1단계에서 복사한 값으로 바꾸세요.
   setx OLLAMA_ORIGINS "chrome-extension://<확장 ID>"
   ```

   기존에 `OLLAMA_ORIGINS` 값이 있다면 쉼표로 이어 붙이세요. macOS/Linux는 [Ollama 공식 안내](https://docs.ollama.com/faq#how-can-i-allow-additional-web-origins-to-access-ollama)를 따르면 됩니다.

> Ollama 없이도 실행 모델을 **Mock**으로 골라 화면 흐름은 확인할 수 있습니다. Mock은 연결 점검용 고정 문구만 반환하며 이야기를 생성하지 않습니다.

## 사용 방법

1. 제타에서 **자기 VN 플롯의 제작 화면**을 엽니다.
2. 툴바의 WorldWeaver 아이콘을 눌러 사이드 패널(**플롯 리허설**)을 엽니다. 처음에는 제타·labs 페이지 읽기 권한을 허용합니다.
3. 각 섹션에서 **현재 VN … 읽기 → 원문 확인 → 확인한 … 적용**을 누릅니다(세계관, 제목, 등장인물, 플레이어블, 인트로). 읽은 값은 적용 전까지 입력을 덮어쓰지 않습니다.
4. **현재 입력으로 선택 비교 시작 →**을 누르면 비교 화면(**같은 시작, 다른 선택**)이 열립니다.
5. 제타의 선택지 탭에서 **현재 VN 선택지 읽기 → 확인한 선택지 적용**을 누르거나 선택 A/B를 직접 입력합니다.
6. (선택) **승인 사건 추가**로 선택·라운드별로 일어날 사건을 지정합니다.
7. 반복 수·라운드를 정하고 **선택별 실행**을 누릅니다. 예상 호출 수가 먼저 표시됩니다.
8. **분기 지도**에서 노드를 눌러 원문을 읽습니다.
9. 더 보고 싶은 실행이 있으면 그 아래 **↳ 이 실행 끝에서 이어보기**를 누르고 다음 선택과 추가 라운드를 넣어 **이어서 실행**합니다. 결과는 부모 실행 아래 점선 상자로 붙습니다.
10. **비교 결과 저장**으로 보관합니다. 이어보기 가지까지 함께 저장되고, 같은 화면에서 다시 불러올 수 있습니다.

입력은 `chrome.storage.local`에 임시 저장되어 패널을 닫았다 열어도 복원됩니다. 제타 원문은 읽기만 하며 수정하지 않습니다.

## CLI로 다시 실행

Node.js 22 이상, 저장소 루트에서:

```powershell
# 선택 비교 (화면의 '비교 입력 저장'으로 받은 파일)
node scripts/run-branch.cjs examples/branch-approved-events.json result-branch.json

# 저장한 결과의 run_1(선택 honest) 끝에서 이어보기. 이어보기의 이어보기는 --from c1
node scripts/run-continue.cjs result-branch.json result-continued.json --choice honest --run run_1 --action "편지를 보여준다" --rounds 2

# 단일 반복 실행 (플롯 리허설 화면의 '엔진 실행 입력 저장' 파일)
node scripts/run-story.cjs examples/story-input-mock.json result-story.json
```

시나리오가 여럿인 분기 프로젝트([계약](docs/spec/data-contract.md))와 지도 확인:

```powershell
# 프로젝트에서 고른 시나리오만 실행 (전체는 --all, 예상 호출량만 보려면 --estimate)
node scripts/run-project.cjs examples/project-two-scenarios.json result-project.json

# 기존 비교 입력을 프로젝트로 명시 변환
node scripts/run-project.cjs examples/genre-mystery.json project-mystery.json --convert

# 저장한 비교 결과를 지도(대안·연속·이어보기)로 보기. --summarize 새결과.json 은 Ollama로 실행마다 장면 요약
node scripts/show-map.cjs result-branch.json --status incomplete

# 시연 결과를 Ollama 없이 지도와 품질 지표로 보기
node scripts/show-map.cjs examples/demo/after.json
node scripts/render-map-svg.cjs examples/demo/after.json demo-map.svg
node scripts/measure-quality.cjs examples/demo/after.json --turns
```

장르 예제도 같은 방식으로 실행할 수 있습니다. 모두 직접 작성한 설정입니다.

- `examples/genre-mystery.json` — 추리: 외딴 섬 등대에서 찢긴 일지 한 장을 보여 줄지, 숨길지
- `examples/genre-romance.json` — 일상·로맨스: 지키지 못한 약속의 사정을 털어놓을지, 안부만 물을지

예제는 Mock 공급자이며, 실제 생성은 입력 파일의 `provider`를 `ollama`와 설치한 모델 이름으로 바꾸면 됩니다. 자유 대화로 돌리려면 `story`에 `"dialogue": "free"`를 더합니다(`examples/demo/romance-before.input.json` 참고). 결과 파일을 덮어쓰지 않으므로 새 경로를 지정하세요. 확장과 CLI는 같은 실행 코드(`extension/branch-engine.js`, `extension/story-engine.js`)를 씁니다.

## 테스트

```powershell
Get-ChildItem tests\*.cjs | ForEach-Object { node $_.FullName }
```

```bash
for t in tests/*.cjs; do node "$t" || echo "FAIL $t"; done
```

실행기(독립성·시드·취소·실패·승인 사건·엄격 모드), 제타 필드 읽기, 패널 DOM 흐름, 저장·복원을 검사합니다. 실제 AI 생성 품질을 채점하는 검사는 아닙니다.

## 코드 구조

```
extension/
  manifest.json          MV3, 사이드 패널
  creator.html/.js       플롯 리허설 화면 (설정 가져오기·입력·단일 반복 실행)
  branch.html/.js        선택 비교 화면 (선택 실행·승인 사건·분기 지도)
  story-engine.js        서사 실행기: 프롬프트 구성, Ollama 호출, 엄격 모드 검사
  map-engine.js          저장 ID 기반 지도 노드·간선, 필터, 장면 요약
  map-flow.js            플로차트 배치·SVG 그리기 (외부 라이브러리 없음)
  branch-engine.js       선택별 실행 계획, 승인 사건 적용, 이어보기(체크포인트·자식 실행), 결과 검증
  vn-*-capture.js        제타 VN 편집기(labs 프레임)에서 필드 읽기
  vn-*-ui.js             읽은 값의 원문 확인·적용 UI
  creator-draft.js       chrome.storage 임시 저장·복원
  *-transfer.js          화면 간 입력 전달
  diagnostics.html/.js   VN 프레임 접근 진단
scripts/                 Node CLI 실행기
tests/                   Node 자동 검사
examples/                예제 입력
docs/                    기획·명세·백로그·검증 기록
```

## 한계

- 결과는 **로컬 모델이 만든 가능한 전개 예시**이며, 제타 자체 모델의 응답을 예측하거나 재현하지 않습니다.
- 작은 로컬 모델은 응답이 반복되는 경향이 있습니다. 동일 응답은 한 번 재요청하고, 계속 반복되면 경고와 함께 원문을 남깁니다.
- 제한 대화는 설정 이탈이 없지만 대사가 틀에 박혔습니다. 자유 대화는 이야기가 살아나지만 모델 검수가 설정에 없는 세부를 다 막지는 못합니다. 이런 대사는 인물의 말로만 남고 확정 사실로 쓰이지 않습니다([품질 측정](docs/verification/story-quality-2026-12-17.md)). 자유 대화는 검수 때문에 실행이 약 4배 오래 걸립니다.
- 지원 범위는 제타 **VN 제작 화면**입니다. 등장인물은 한 번에 한 명씩, 최대 3명까지 가져옵니다. 이미지·의상·스타일·플러그인은 가져오지 않습니다.
- 이어보기 가지에는 아직 작성자 승인 사건 규칙을 새로 걸 수 없습니다(부모에서 확정된 사건은 이어받음).
- 기획 단계에서 구상한 장면별 LoRA 이미지 비교는 후속 계획이며 구현하지 않았습니다([기획서](docs/design/branch-rehearsal.md)).

## 문서

- [기획서](docs/design/branch-rehearsal.md) · [기능 목록](docs/features.md) · [진행 현황](docs/PROGRESS.md)
- [Epic·Task 백로그와 작업 기록](docs/epic/implementation-backlog.md)
- [승인 사건 명세](docs/spec/approved-events.md) · [엄격 모드 검증](docs/verification/closed-world-grounding.md)
- [실제 Chrome 전체 흐름 검증](docs/verification/chrome-flow-2026-12-17.md)
- [시연 사례: 발견 → 설정 수정 → 재실행](docs/demo-case.md) · [이야기 품질 전후 측정](docs/verification/story-quality-2026-12-17.md)
- [버전별 변경 기록](docs/CHANGELOG.md)
