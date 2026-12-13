# FTL 기능 요구사항 (Functional Requirements)

SSD FTL(Flash Translation Layer)의 기능 요구사항을 기능 영역별로 그룹핑하여 관리한다.

## 문서 구조

| 폴더 | 영역 | 핵심 목적 |
|------|------|-----------|
| [01_address_mapping](01_address_mapping/requirements.md) | 주소 변환 | LBA → PBA 매핑의 정확성 |
| [02_write_path](02_write_path/requirements.md) | 쓰기 경로 / 데이터 배치 | 페이지 집계, 병렬성, 스트림 분리 |
| [03_garbage_collection](03_garbage_collection/requirements.md) | 가비지 컬렉션 | free block 확보 (공간 회수) |
| [04_wear_leveling](04_wear_leveling/requirements.md) | 웨어 레벨링 | 블록 간 마모 평준화 (수명) |
| [05_bad_block_management](05_bad_block_management/requirements.md) | 불량 블록 관리 | 불량 블록 격리 및 대체 |
| [06_metadata_recovery](06_metadata_recovery/requirements.md) | 메타데이터 영속화 / SPO 복구 | 전원 차단 후 일관성 복구 |
| [07_host_commands](07_host_commands/requirements.md) | 호스트 명령 지원 | TRIM, Flush, Format, SMART 등 |
| [08_read_reclaim](08_read_reclaim/requirements.md) | 데이터 신뢰성 유지 (Read Reclaim) | read disturb / retention 방어 |
| [09_slc_cache](09_slc_cache/requirements.md) | SLC 캐시 관리 | 쓰기 버스트 흡수 및 migration |

각 폴더에는 `requirements.md`(요구사항 상세)와 `usecase.md`(유스케이스 다이어그램, mermaid)가 있다. 유스케이스 액터는 HIL·FIL 기본에, 백그라운드 그룹은 내부 트리거(수위/주기), 06은 전원 이벤트가 추가된다.

## 요구사항 ID 규칙

- 형식: `FR-<그룹번호>.<일련번호>` (예: FR-3.2 = 가비지 컬렉션 그룹의 2번 요구사항)
- 각 요구사항은 **요구사항 서술 / 근거(Rationale) / 검증 기준(Acceptance Criteria)** 세 항목으로 작성한다.
- 비기능 요구사항(WAF 목표치, tail latency, TTR, 메모리 예산 등)은 별도 NFR 문서로 분리 예정.

## 요약: 다섯 축

FTL 기능 요구사항은 다음 다섯 축으로 묶인다.

1. **정확성** — 주소 매핑(01), 메타데이터/SPO 복구(06)
2. **공간 회수** — 쓰기 경로(02), GC(03)
3. **수명** — 웨어 레벨링(04), 불량 블록 관리(05)
4. **신뢰성** — read reclaim/refresh(08)
5. **호스트 프로토콜 지원** — 호스트 명령(07), SLC 캐시(09)
