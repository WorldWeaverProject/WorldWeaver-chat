# 이전 시제품: 아크 배급·비축

과제 초기에 만든 시제품입니다. 기존 개인 프로젝트 WorldWeaver의 생존·자원 시뮬레이션 엔진(`extension/vendor/engine.js`)을 확장 패널에 붙여, 플레이어가 "식량을 배급할지, 비축할지" 고르면 하루 결과를 카드로 재생했습니다.

제타의 다양한 장르와 창작 맥락에 맞지 않아 방향을 바꿨고, 현재 확장(`../../extension`)은 이 코드를 사용하지 않습니다. 기획 변경 과정의 근거로 남겨 둡니다. 자세한 배경은 [시나리오](scenario.md)와 [작업표](docs/tasks.md)에 있습니다.

```bash
# 저장소 루트에서
for t in legacy/ark-prototype/tests/*.cjs; do node "$t"; done
```
