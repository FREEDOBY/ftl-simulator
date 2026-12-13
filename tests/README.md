# 테스트 구성

프레임워크: **GoogleTest (gtest)** — unit·integration 공통.

| 폴더 | 종류 | 대상 | mock 전략 |
|---|---|---|---|
| `unit/` | unit test | FTL 모듈 단위 — 모듈 하나를 떼어 상태머신·자료구조 로직 검증 | **테스트별 소형 double** — 대상 모듈이 의존하는 인터페이스만 gmock/수제 fake로 좁게. 테스트 파일 옆에 두고 공용화하지 않는다 |
| `integration/` | integration test | FTL 전체를 HostMock ↔ NandMock 사이에 끼워 유스케이스·장애(media fail·SPO) 시나리오 검증 | **`integration/mock/`의 풀 시뮬레이터** — HostMock(Workload·Verifier·AckTracker) + NandMock(NandModel·ErrorInject·PowerCut). integration 전용이며, 시뮬레이터 자체의 self-test도 여기서 돈다 |

- `src/`에는 실구현(FTL 15개 모듈 + common)만 둔다 — mock은 검증 장치이므로 tests 소속
  (design/module_architecture.md: "실제 구현 대상은 FTL의 15개 모듈뿐").
- integration의 경계 계약은 design/module_architecture.md의 "Mock 경계 인터페이스" 참조
  (`submit/on_complete`, `nand_read/nand_program/nand_erase`).
