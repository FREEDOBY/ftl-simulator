# 01. 주소 변환 (Address Mapping)

호스트의 논리 주소(LBA)를 NAND 물리 주소(채널/다이/플레인/블록/페이지)로 변환하는 FTL의 최상위 핵심 기능. 모든 다른 기능(GC, WL, reclaim)은 이 매핑 테이블을 갱신하는 소비자다.

---

## FR-1.1 LBA → PBA 변환

**요구사항**: 호스트의 모든 read/write 요청에 대해 LBA를 유효한 물리 주소로 변환해야 한다.

**근거**: NAND는 블록 디바이스 인터페이스를 직접 제공하지 않으므로 변환 계층이 필수.

**검증 기준**:
- 임의 LBA에 쓴 데이터를 즉시/지연 읽기 시 동일 데이터가 반환된다 (data integrity 비교).
- 전체 LBA 범위(경계 포함: LBA 0, 최대 LBA)에서 변환이 성공한다.

## FR-1.2 Out-of-place 쓰기와 원자적 매핑 갱신

**요구사항**: 쓰기는 out-of-place로 수행하고, program 완료 시점에 매핑 테이블을 원자적으로 갱신해야 한다. 갱신 중인 LBA에 대한 동시 읽기가 stale 또는 반쯤 갱신된 매핑을 참조해서는 안 된다.

**근거**: NAND는 in-place update 불가(erase-before-write). 매핑 갱신과 읽기의 race는 silent data corruption으로 직결된다.

**검증 기준**:
- 동일 LBA에 대한 write/read 동시 발행 스트레스 테스트에서 읽기는 항상 "이전 버전 전체" 또는 "새 버전 전체" 중 하나만 반환한다.
- 매핑 갱신 전 program 실패 시 기존 매핑이 유지된다 (롤백 가능).

## FR-1.3 Unmapped LBA 읽기 처리

**요구사항**: 매핑되지 않은(한 번도 쓰이지 않았거나 trim된) LBA 읽기에 대해 정해진 패턴(기본: all-zero)을 반환해야 한다.

**근거**: NVMe/UFS 스펙상 deallocated 영역 읽기는 결정적(deterministic) 값을 반환해야 하며, 쓰레기 값 반환은 보안 문제(이전 사용자 데이터 노출)가 된다.

**검증 기준**:
- Format 직후 전체 LBA 읽기 결과가 all-zero이다.
- Trim 후 해당 LBA 읽기 결과가 all-zero이다.

## FR-1.4 매핑 테이블 부분 캐싱 (Demand Loading)

**요구사항**: 매핑 테이블 전체가 DRAM에 상주할 수 없는 구성(DRAM-less, HMB)에서는 테이블을 세그먼트 단위로 분할하여 NAND에 저장하고, 캐시 미스 시 해당 세그먼트를 로드해야 한다. 캐시 교체 시 dirty 세그먼트는 NAND에 flush되어야 한다.

**근거**: Page-level mapping은 1TB당 약 1GB의 테이블이 필요. 저가형/모바일 제품은 이를 전부 DRAM에 둘 수 없다.

**검증 기준**:
- 캐시 크기를 최소로 제한한 구성에서 전체 LBA 랜덤 read/write가 정상 동작한다.
- 캐시 미스율 증가에 따른 성능 저하가 설계 예측 범위 내이다.
- SPO 후 dirty 세그먼트 유실로 인한 매핑 불일치가 없다 (06번 그룹과 연계).

## 설계 노트

- 매핑 방식: page-level 기반 (block/hybrid 대비 랜덤 쓰기 성능 우위). 테이블 메모리 비용은 FR-1.4로 완화.
- 역방향 매핑(P2L)은 각 페이지 OOB에 기록 — GC valid 판정 및 SPO 복구(FR-6.2)에 사용.
