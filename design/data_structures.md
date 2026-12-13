# FTL 자료구조 설계 — 소유 모듈별 인벤토리

module_architecture.md의 "블록 상태의 단일 소유자" 원칙에 따라, 모든 자료구조는 소유 모듈을 명시한다.
크기 감각은 1TB(매핑 4KB, 블록 16MB 가정) 기준. mock 지오메트리에서는 전부 무시 가능한 크기다.

## 관통 규칙

1. **세밀 단위(4K/page) 상주 메타는 L2P 테이블 하나뿐.** 나머지는 블록 단위 집계로 유지한다 — 단위를 한 단계 내릴 때마다 크기가 ×1024(page), ×4096(4K)으로 폭발한다.
2. **재계산 가능하면 저장하지 않는다.** VPC·free pool·validity·블록 state는 부팅 복구 때 L2P에서 전수 재계산 (SPO 시퀀스의 "파생 정보 재계산" 단계).
3. **복원 불가능한 것만 확실히 영속화한다.** P/E count·bad block table·맵 디렉토리/루트 — 잃으면 다시 만들 수 없는 물리적 사실의 기록. 메타 중의 메타는 이중화+CRC (FR-8.4).
4. 세밀 정보는 가능하면 **NAND 자신에게 떠넘긴다** (OOB P2L) — 쓸 때 공짜로 동봉하고 필요할 때(GC/복구)만 읽는다.

---

## 1. 매핑 (AddressTranslator)

| 자료구조 | 내용 | 크기 (1TB) | 영속화 |
|---|---|---|---|
| **L2P 테이블** | `ppn_t l2p[NUM_LPN]` — 배열 index = LPN, 값 = PPN(4B). unmapped 표현은 예약값(예: 0xFFFFFFFF) — 플래그 비트 사용 여부는 미결 | 1GB (용량의 0.1%) | 세그먼트(1024엔트리 = 4KB) 단위 dirty flush (FR-1.4) |
| **세그먼트 dirty bitmap** | 세그먼트당 1bit — flush 대상 추적 | 32KB | 불필요 (파생) |
| **맵 디렉토리 + 루트** | map of map: seg → NAND 위치(PBA). 세그먼트를 flush할 때마다 해당 PBA 갱신. 루트는 체크포인트에 포함 | ~1MB | **필수** |
| 세그먼트 캐시 (DRAM-less/HMB 구성 시) | 상주 세그먼트 슬롯 + 교체 정책(LRU) + dirty 추적 | 구성따라 | 불필요 |

- PPN(4B) 비트 배치: `block | die(2b) | plane(1b) | page(10b) | offset(2b)` — 32비트로 물리 16TB까지 표현 가능.

## 2. 블록·superblock 관리 (BlockAllocator)

관리 단위가 둘로 갈린다 — **블록의 평생 이력은 물리 블록 단위**(블록은 erase 후 흩어져 다음엔 다른
superblock에 조립되므로 이력이 개별적), **이번 조립의 운영 정보는 superblock 단위**(쓰기·close·erase가
묶음으로 진행되므로).

| 자료구조 | 내용 | 크기 | 영속화 |
|---|---|---|---|
| **블록 메타 테이블** (물리 블록당) | `{P/E(4B), read_count(4B), owner_sb(2B)}` ≈ 10B — owner_sb는 현재 소속 superblock 역포인터 (reclaim 트리거(블록)→처리 단위(superblock)의 다리, erase 시 무효화) | ~0.7MB | 아래 필드별 참조 |
| **superblock 메타 테이블** (superblock당) | `{state(free/open/closed), mode(SLC/TLC), VPC}` — GC·reclaim·WL의 victim 선정·이동·erase는 superblock 단위 (module_architecture.md 결정 사항) | 수 KB | state/mode는 체크포인트, VPC는 재계산 |
| **free pool** | plane별 free 블록 목록 — 저P/E 우선 선택 (dynamic WL 주입점, FR-4.2) | 포인터뿐 | 재계산 |
| (선택) **validity bitmap** | 4K당 1bit — GC 때 victim OOB 전수 읽기를 생략하는 최적화 | 32MB | 재계산. **채택 여부 미결** |

필드별 영속화 전략:

| 필드 | 단위 | 갱신 | 리셋 | SPO 전략 | 근거 |
|---|---|---|---|---|---|
| P/E count | **물리 블록** | erase마다 +1 | 없음 (평생 누적) | **체크포인트 필수** — L2P에서 재계산 불가 | FR-4.1 |
| read count | **물리 블록** | 그 블록 read마다 +1 | erase 시 0 | 체크포인트에 **근사치** — 매 read journal은 불가. 오차는 patrol(FR-8.2)이 RBER 실측으로 보완 (이중 방어) | FR-8.1 |
| owner_sb | **물리 블록** | 조립/erase 시 | erase 시 무효 | 불필요 — superblock 구성표(필수 영속화)에서 재구성 | — |
| VPC | **superblock** | L2P 교체마다 ±1 | erase 시 0 | 저장 안 함 — L2P 재구성 후 전수 재계산 | FR-3.2 |
| state / mode | **superblock** | 전이 시 | — | open 목록·mode는 체크포인트, 나머지 파생 | FR-9.1 |

- superblock 수준의 P/E가 필요하면(WL victim 판단 등) 멤버 8개의 max/avg를 그때 계산 — 저장하지 않는 파생값.
  멤버들의 P/E는 조립 첫날부터 제각각이므로(각 plane이 임의 free 블록 제공 + 중간 교체) superblock 단위 P/E는 성립하지 않는다.

## 3. 배치 (PageAllocator)

| 자료구조 | 내용 | 영속화 |
|---|---|---|
| **superblock 구성표** | superblock → (die, plane)별 실제 블록 번호. **bad block 자리는 같은 plane의 대체 블록으로 조립** — bad block을 흡수하는 유일한 간접 계층 (L2P는 bad를 모른다) | 필수 |
| **스트림별 오픈 superblock + write pointer** | host / GC / fold 스트림 각각: 현재 superblock id + 다음 page offset. 순차 append만 허용 (NandMock이 위반 즉시 assert) | 체크포인트 + SPO 시 P2L 스캔으로 보정 |

- 오픈 superblock 수 상한 = SPO 복구 스캔 비용(TTR, FR-6.5)의 직접 변수.
- **(결정) 미완성 superpage는 padding으로 close** — module_architecture.md 결정 사항 참조.
- 멤버 교체는 시점에 따라 비용이 다르다: **조립 시** = 자유 교체(구성표의 존재 이유) ·
  **open 중 RTBB** = 교체 가능하나 이미 쓴 pg를 교체 블록에 복사(copy-back)해야 함(순차 program 규칙),
  대안은 조기 close+padding — **방식 선택은 미결** · **closed 후** = 교체 무의미, 해당 멤버의 valid만
  reclaim으로 빼내고 superblock GC 때 일괄 정리.

## 4. 신뢰성 (BadBlockHandler · ReadReclaimer)

| 자료구조 | 내용 | 영속화 |
|---|---|---|
| **bad block table** | 블록당 1bit (initial + grown 공용 명단) + spare 잔량 카운터 | **필수, 이중화** (FR-5.3) |
| **reclaim 큐** | 이동 대기 블록 id FIFO (+사유) | 불필요 — 잃으면 patrol이 재발견 |
| **patrol cursor** | 다음 순회 블록 위치 | 근사 |

- bad 등록 기준: program/erase fail은 즉시 등록. read UECC는 등록이 아니라 reclaim → erase → 재사용 + 관찰 — **반복 시 승격 기준(N)은 미결**.

## 5. 실행 (JobScheduler) — 전부 휘발, SPO 시 빈 상태로 시작 (FR-6.3 의미론)

| 자료구조 | 내용 |
|---|---|
| **job descriptor 풀** | 고정 배열 + free list. 클래스별 예약 경계 (GC/META 예약 = 교착 방지, FR-3.1) |
| **nand_req descriptor 풀** | 고정 배열 + free list |
| **클래스별 ready 큐 ×8** | HOST_FG~META — descriptor 내장 qnode로 침입형 체이닝 (별도 할당 없음) |
| **이벤트 큐** | NAND 완료 이벤트 (nand_req* 반환) |

## 6. 쓰기·메타 경로 (WriteAggregator · MetaRecovery)

| 자료구조 | 내용 | 영속화 |
|---|---|---|
| **쓰기 버퍼** | 4K 슬롯 × N + LPN 태그, NAND page 집계 상태, 미ack 추적 | 휘발 — 미ack 쓰기의 유실은 정의상 허용 (FR-6.3) |
| **journal 버퍼** | `{LPN, new PPN}` 증분 엔트리. 체크포인트 사이의 변경분 | 임계치·Flush·체크포인트 시 NAND 메타 영역으로 |
| **체크포인트 이미지** | 각 모듈 직렬화 콜백 수집본: P/E 테이블, bad table, 맵 디렉토리/루트, 오픈 superblock 목록, read count 근사치 | NAND 메타 영역, **이중화 + CRC** (FR-8.4) |

## 7. NAND 쪽에 떠넘긴 것 (DRAM 비용 0)

| 위치 | 내용 | 용도 |
|---|---|---|
| **page OOB** | P2L(주인 LPN ×4) + 기록 순번(seq) + CRC | GC valid 판별(OOB→L2P 역검증 = CAS와 동일 검사), SPO replay 순서 (FR-6.2) |

## 8. 통계 (HealthMonitor)

누적 host/NAND 쓰기량(→WAF), media error 수, 평균·최대 P/E, spare 잔량 — SMART/EOL 판정용 (FR-7.4). 근사 영속화.

---

## 미결 사항 (이 문서 소관)

- unmapped 표현: 예약값(0xFFFFFFFF) vs PPN 상위 플래그 비트 (표현 범위 트레이드오프)
- validity bitmap 채택 여부 (32MB DRAM vs GC 시 OOB 스캔 비용)
- read count 근사 영속화 주기 (체크포인트 동승 vs 별도 저주기)
- read UECC 블록의 grown BB 승격 기준 (반복 횟수 N, 관찰 방식)
- journal 엔트리 포맷 (LPN+PPN 외 trim 표현, 배치 압축 여부)
- 풀 크기·클래스별 예약 비율 (job_scheduler_design.md와 공유 — 워크로드 시뮬레이션 후)
- open 중 RTBB 발생 시 멤버 교체 방식: copy-back 교체 vs 조기 close+padding
