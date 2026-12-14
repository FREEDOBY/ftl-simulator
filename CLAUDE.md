# FlashTransferLayer — 프로젝트 지침

SSD FTL(Flash Translation Layer) 시뮬레이터. FTL Core만 실구현하고 양쪽 경계는 mock으로 대체한다
(HostMock ↔ **FTL 15개 모듈** ↔ NandMock — design/module_architecture.md).

## 개발 워크플로 — TDD (필수)

모든 구현은 TDD 사이클로 진행한다:

1. **Red** — 실패하는 테스트를 먼저 작성 (근거: requirements/FR-*, design/ 문서)
2. **Green** — 통과하는 최소 구현
3. **Refactor** — 테스트 유지한 채 정리
4. **Regression** — `.\build.ps1` 전체 실행(빌드 + ctest 전체), 기존 테스트 전부 통과 확인 후 보고

## 빌드·테스트

- **반드시 `.\build.ps1` 사용** (`-Clean` 옵션으로 전체 재빌드). 이 PC에는 cmake/컴파일러가 PATH에 없고
  VS2019 BuildTools뿐이라, 스크립트가 vcvars + 번들 CMake/Ninja를 자동 구성한다. cmake 직접 호출 금지.
- C++17, MSVC `/W4 /permissive- /utf-8 /EHsc` — 경고 0 유지.
- 새 테스트 파일은 `tests/unit/*.cpp`, `tests/integration/*.cpp`에 추가하면 GLOB로 자동 포함된다.

## 테스트 배치 규칙 (tests/README.md)

- `tests/unit/` — 모듈 단위. mock은 **테스트별 소형 double**(gmock/수제 fake)을 테스트 파일 옆에. 공용화 금지.
- `tests/integration/` — HostMock ↔ FTL ↔ NandMock 유스케이스·장애 시나리오.
  풀 시뮬레이터는 `tests/integration/mock/` 전용 (시뮬레이터 self-test 포함).
- `src/`에는 실구현만 (ftl/ 15개 모듈 + common/). mock을 src에 두지 않는다.

## 설계 근거 문서 (구현 전 반드시 참조)

- `design/module_architecture.md` — 모듈 분해, FR 매핑, **결정 사항**(padding close, GC 단위 = superblock 등), mock 경계 계약
- `design/job_scheduler_design.md` — 중앙 실행 엔진: Job/descriptor 모델, step() 계약, 디스패치 정책
- `design/data_structures.md` — 자료구조 인벤토리(소유 모듈·단위·영속화), PPN 비트 배치, 미결 사항
- 용어: 4KB = logical page(LPN) · 16KB = NAND page · superpage 128KB · 지오메트리 상수는
  `src/common/geometry.h` ↔ `tools/remotion/src/arch/geometry.ts` 동기 유지

## 작업 방식

- 설계·네이밍·구조가 걸린 변경은 **제안 → 사용자 확답 → 적용** 순서를 지킨다. 질문("이게 뭐야?")은
  질문일 뿐이다 — 설명하고 멈추고, 수정은 지시받은 것만.
- 커밋·푸시는 사용자가 요청할 때만. 메시지는 한국어.
- `tools/remotion/` — 설계 설명 영상 (Remotion). `npm start`로 Studio 미리보기, 영상 수정 시
  장면 분할 + 우상단 페이지 배지 형식 유지.
  - **글자 크기 규칙**: 1920×1080 기준 모든 텍스트 **최소 22px** (장면 제목 30px). 글자를 줄여서
    공간에 맞추지 말고 도형·박스·간격을 키우거나 문구를 축약한다. 수정 후 `npx remotion still`로
    장면별 스틸을 렌더해 겹침·잘림을 눈으로 검수한다.
