# FTL 모듈 아키텍처 제안

requirements/ 의 9개 기능 그룹(FR-1 ~ FR-9)을 담당할 모듈 분해안. 설계 원칙은 세 가지다.

1. **이동 엔진 단일화** — GC·WL·read reclaim·SLC fold는 "트리거만 다른 블록 이동"이므로 이동 실행부는 하나의 모듈(DataRelocator: Block Mover)로 통합하고, 각 기능은 트리거/정책만 소유한다.
2. **블록 상태의 단일 소유자** — free pool, VPC, P/E count, read count 등 블록 메타는 Block Manager가 단독 소유하고 나머지는 조회/요청만 한다 (일관성·SPO 복구 단순화).
3. **중앙 실행 엔진 (Job 모델)** — FTL의 모든 작업(호스트 I/O 포함, GC/WL/reclaim/fold/patrol/체크포인트)은 **Job**으로 등록되고, JobScheduler의 이벤트 루프가 정책에 따라 실행한다. 모듈이 각자 실행 흐름을 가지면 QoS 제어가 불가능하다 — 모듈은 Job 생성자·상태머신 제공자일 뿐이다. 상세: [job_scheduler_design.md](job_scheduler_design.md)

---

## 레이어 구성

```
┌──────────────────────────────────────────────────────────────────────┐
│  HostMock — HIL 대체 (테스트 하네스)                          [MOCK] │
│  ┌────────────┐ ┌────────────┐ ┌────────────┐                        │
│  │  Workload  │ │  Verifier  │ │ AckTracker │                        │
│  └────────────┘ └────────────┘ └────────────┘                        │
├──────────────────── submit(cmd) / on_complete ───────────────────────┤
│  FTL                                                     [실제 구현] │
│  ┌──────────────────────────────────────────────────────────────────┐│
│  │  진입:   RequestDispatcher (요청 분배) · HealthMonitor (SMART)   ││
│  ├──────────────────────────────────────────────────────────────────┤│
│  │  전경:   AddressTranslator   WriteAggregator   PageAllocator     ││
│  │          SlcCacheManager                                         ││
│  │  배경:   GarbageCollector    WearLeveler       ReadReclaimer     ││
│  │          DataRelocator                                           ││
│  │  기반:   BlockAllocator      BadBlockHandler   MetaRecovery      ││
│  │          ReadErrorHandler                                        ││
│  ├──────────────────────────────────────────────────────────────────┤│
│  │  횡단:   JobScheduler (백그라운드 작업 QoS 중재)                 ││
│  └──────────────────────────────────────────────────────────────────┘│
├────────────── nand_read / nand_program / nand_erase ─────────────────┤
│  NandMock — FIL 대체 (NAND 시뮬레이터)                        [MOCK] │
│  ┌────────────┐ ┌─────────────┐ ┌────────────┐ ┌───────────────┐     │
│  │ NandModel  │ │ ErrorInject │ │  PowerCut  │ │ Timing (선택) │     │
│  └────────────┘ └─────────────┘ └────────────┘ └───────────────┘     │
└──────────────────────────────────────────────────────────────────────┘
```

mock 결정에 따른 구 아키텍처 대비 변경점:

- **HIL 폐기 → HostMock**: 실물 CMD/NSM/ADMIN/HEALTH는 구현하지 않는다. 단, FTL이 소유해야 하는 FR-7 로직(TRIM/Flush/Format 처리, SMART 집계)은 mock으로 보낼 수 없으므로 **FTL 내부의 RequestDispatcher(요청 분배)와 HealthMonitor(SMART/EOL) 모듈로 흡수**한다. HIL은 어느 아키텍처에서든 프로토콜 명령을 내부 요청으로 변환해 내려보내므로, FTL 진입 모듈은 "host command"가 아닌 "변환된 요청"을 다룬다.
- **FIL 폐기 → NandMock**: NDS(다이 큐/채널 중재)는 NandMock 내부 모델로 대체. 단 **ReadErrorHandler는 FTL로 이동** — 오류 복구 에스컬레이션(FR-8.3)은 그 자체가 검증 대상인 FTL 로직이기 때문이다. NandMock은 ecc_result(정정 비트 수/UECC)를 보고만 하고, 무엇을 할지는 ReadErrorHandler가 결정한다.
- **네임스페이스(FR-7.3)는 mock 단계에서 단일로 고정**하고 실물 HIL 교체 시 재도입한다.

---

## 모듈 정의 및 FR 매핑

### HostMock — HIL 대체 [MOCK]

| 모듈 | 이름 | 책임 | 비고 |
|------|------|------|------|
| **Workload** | Workload Generator | read/write/trim/flush 명령을 구조체 레벨로 직접 발행 (프로토콜 파싱 생략). 순차/랜덤, hot-cold skew(zipf), 버스트-idle 반복, 용량 채움 후 overwrite 등 시나리오 스크립트 | 모든 FR 검증의 입력 |
| **Verifier** | Integrity Checker | 쓰기 데이터에 (LBA, 버전 seed) 패턴 주입, 읽기 시 기대 패턴 비교 — 구버전 반환(version regression) 즉시 검출 | FR-1.2, FR-3.3 검증 |
| **AckTracker** | Persistence Tracker | ack/flush 시점 기록 → SPO 후 "ack된 쓰기 유실" 판정 | FR-6.3 검증 |

### FTL — 전경(foreground) 경로

| 모듈 | 이름 | 책임 | 담당 FR |
|------|------|------|---------|
| **RequestDispatcher** | 요청 분배기 (구 FE/CMD/ADMIN) | 변환된 내부 요청의 수용 큐·완료 응답, read/write/trim/flush/format 요청을 담당 모듈로 라우팅. 네임스페이스는 단일 고정 | FR-7.1, FR-7.2 |
| **HealthMonitor** | 상태 감시기 (구 HEALTH) | 쓰기량/WAF/P/E/spare 잔량 집계, 수명 보고, EOL 판정 및 read-only 전환 | FR-7.4 |
| **AddressTranslator** | 주소 변환기 (구 ATU) | L2P 매핑 테이블 소유. 조회/원자적 갱신, unmapped 읽기 처리, trim에 의한 매핑 해제. 테이블 세그먼트 캐시(demand loading, dirty flush) 포함 | FR-1.1~1.4, FR-7.1(매핑 해제부) |
| **WriteAggregator** | 쓰기 집계기 (구 WBM) | 호스트 쓰기 데이터 버퍼링, 페이지 단위 집계, partial write 병합, Flush/FUA 영속화 보장 | FR-2.1, FR-2.4 |
| **PageAllocator** | 배치·페이지 할당기 (구 DPM) | 오픈 블록(스트림별) 관리, superblock 구성·스트라이핑, 다음 기록 위치(PBA) 발급. host/GC/fold 스트림 분리 | FR-2.2, FR-2.3 |
| **SlcCacheManager** | SLC 캐시 운용 (구 SCM) | SLC 캐시 크기 동적 조정, SLC/TLC 모드 결정, 캐시 소진 시 fallback, fold 트리거 (fold 실행은 DataRelocator에 위임) | FR-9.1, FR-9.2 |

### FTL — 배경(background) 유지 기능

| 모듈 | 이름 | 책임 | 담당 FR |
|------|------|------|---------|
| **GarbageCollector** | GC 정책 (구 GCM) | free block 수위 감시, GC 기동 판단, victim 선정(정책 플러그인: Greedy/Cost-Benefit), 이동 요청 생성 | FR-3.1, FR-3.2, FR-3.5 |
| **WearLeveler** | 마모 평준화 (구 WLM) | P/E 편차 감시(BlockAllocator 조회), static WL 대상 선정, dynamic WL 정책 제공(BlockAllocator의 할당 정책에 주입) | FR-4.2, FR-4.3 |
| **ReadReclaimer** | 읽기 열화 재기록 (구 RRM) | read count/RBER 임계치 감시, patrol read 스케줄 소유, reclaim 큐 관리 | FR-8.1, FR-8.2 |
| **DataRelocator** | 공용 이동 엔진 (구 BKM) | **GC/WL/reclaim/fold 공용 이동 실행부**. victim의 valid page 판독 → 재기록 → L2P 갱신 → 이동 중 호스트 쓰기 race 처리(이동본 폐기) → 원본 반납 | FR-3.3, (FR-4.3/8.x/9.2의 실행부) |

### FTL — 자원·메타 관리

| 모듈 | 이름 | 책임 | 담당 FR |
|------|------|------|---------|
| **BlockAllocator** | 블록 할당·상태 추적 (구 BLM) | **블록 상태의 단일 소유자**: free pool, 블록 할당/반납(erase 포함), VPC, P/E count, read count, 블록 모드(SLC/TLC). 할당 시 저P/E 우선(dynamic WL 반영) | FR-3.1(수위 데이터), FR-4.1, FR-4.2(실행부) |
| **BadBlockHandler** | 불량 블록 처리 (구 BBM) | initial BB 스캔, grown BB 등록·격리, 실패 블록의 데이터 rebuild 지시(DataRelocator 활용), spare 잔량 관리 | FR-5.1~5.3 |
| **MetaRecovery** | 메타 영속화·복구 (구 MTM) | 메타데이터 체크포인트(각 모듈의 직렬화 콜백 수집), journal 기록, 부팅 시 복구 오케스트레이션(체크포인트 로드 → 오픈 블록 P2L 스캔 → replay → 파생 정보 재계산), 쓰다 만 페이지/lower-page 처리, 메타 영역 자체 보호(이중화·CRC) | FR-6.1~6.5, FR-8.4 |
| **ReadErrorHandler** | 읽기 에러 복구 (구 ERH) | read 실패 시 에스컬레이션: retry 파라미터 변경 재읽기 → soft decoding 요청 → RAID 패리티 복구(구성 시). program/erase fail을 BadBlockHandler에 전파, 복구 성공 데이터의 reclaim을 ReadReclaimer에 요청. NandMock이 보고한 ecc_result를 입력으로 동작 (구 FIL에서 FTL로 이동) | FR-8.3, FR-5.2(실패 전파) |

### 횡단 모듈

| 모듈 | 이름 | 책임 | 담당 FR |
|------|------|------|---------|
| **JobScheduler** | 중앙 실행 엔진 (구 JSC) | FTL의 모든 작업을 Job 단위로 실행하는 이벤트 루프. 클래스별 ready 큐(host-fg/flush/GC/WL/reclaim/fold/patrol/meta) 소유, 우선순위·비율 정책으로 디스패치. Job은 NAND 명령 발행 시 suspend, 완료 이벤트에 resume (run-to-completion 협조 스케줄링). free 수위·idle 기반 동적 가중치, SPO/flush 시 quiesce(전 Job 배수) 지원 | FR-3.4, FR-3.5/8.2/9.2의 "양보·스로틀링" 조항 전체 |

### NandMock — FIL 대체 [MOCK]

| 모듈 | 이름 | 책임 | 비고 |
|------|------|------|------|
| **NandModel** | NAND Model | 블록×페이지 저장 모델 + 페이지별 OOB(P2L 기록). erase-before-write 위반, 블록 내 페이지 순차 program 위반, erase 단위 위반을 **즉시 assert** — FTL 버그를 가장 빨리 잡는 안전망. 파일 기반 영속화로 재부팅 시뮬레이션 지원 | NAND 의미론 강제 |
| **ErrorInject** | Error Injector | program fail / erase fail 주입, ECC 정정 비트 수 보고·UECC 발생, read disturb/retention 가속 모델 | FR-5.2, FR-8.x 검증 |
| **PowerCut** | SPO Injector | 임의 시점 전원 차단 — program 중이던 페이지를 불안정 상태로 만들고 DRAM측 상태 소실 재현 | FR-6.x 검증 |
| **Timing** | Timing Model (선택) | read/program/erase 지연, 다이 병렬성 모사 (구 NDS 역할의 시뮬레이션). 성능 실험 단계에서 활성화 | FR-2.2 성능 검증 |

---

## FR 커버리지 매트릭스 (요구사항 ↔ 모듈)

모든 FR이 주담당 모듈에 배치되었는지 검증하는 표. 공백은 FR-7.3 하나뿐이며 이는 의도된 보류다.

| FR | 내용 요약 | 주담당 | 협력 |
|----|----------|--------|------|
| FR-1.1 | LBA→PBA 변환 | AddressTranslator | — |
| FR-1.2 | out-of-place 쓰기·원자적 매핑 갱신 | AddressTranslator | WriteAggregator, PageAllocator |
| FR-1.3 | unmapped 읽기 zero 반환 | AddressTranslator | — |
| FR-1.4 | 매핑 테이블 demand loading | AddressTranslator | MetaRecovery(세그먼트 영속화) |
| FR-2.1 | 페이지 단위 집계·partial write | WriteAggregator | — |
| FR-2.2 | 병렬성 스트라이핑 | PageAllocator | NandMock Timing(검증) |
| FR-2.3 | 쓰기 스트림 분리 | PageAllocator | DataRelocator(GC 스트림 사용) |
| FR-2.4 | Flush/FUA 영속화 | WriteAggregator | RequestDispatcher(명령 수신) |
| FR-3.1 | GC 기동 조건 | GarbageCollector | BlockAllocator(수위 데이터) |
| FR-3.2 | victim 선정 정책 | GarbageCollector | — |
| FR-3.3 | GC 이동 중 호스트 쓰기 race | DataRelocator | AddressTranslator(CAS 갱신 지점) |
| FR-3.4 | GC 스로틀링 | JobScheduler | GarbageCollector |
| FR-3.5 | background GC | GarbageCollector | JobScheduler(idle 감지) |
| FR-4.1 | P/E count 추적 | BlockAllocator | MetaRecovery(영속화) |
| FR-4.2 | dynamic WL | BlockAllocator(실행) | WearLeveler(정책) |
| FR-4.3 | static WL | WearLeveler | DataRelocator(실행) |
| FR-5.1 | initial bad block 인식 | BadBlockHandler | — |
| FR-5.2 | grown bad block 처리 | BadBlockHandler | ReadErrorHandler(실패 전파), DataRelocator(rebuild) |
| FR-5.3 | bad block 목록 영속화 | BadBlockHandler | MetaRecovery |
| FR-6.1 | 메타 체크포인트 | MetaRecovery | 전 모듈(직렬화 콜백) |
| FR-6.2 | journal / P2L | MetaRecovery | WriteAggregator·DataRelocator(OOB 기록) |
| FR-6.3 | SPO 복구 일관성 | MetaRecovery | AddressTranslator, BlockAllocator(재계산) |
| FR-6.4 | 쓰다 만 페이지 처리 | MetaRecovery | NandMock PowerCut(검증) |
| FR-6.5 | 복구 시간(TTR) 한도 | MetaRecovery | PageAllocator(오픈 블록 수 상한) |
| FR-7.1 | TRIM/Deallocate | RequestDispatcher | AddressTranslator(매핑 해제) |
| FR-7.2 | Flush/Write Zeroes/Format/Sanitize | RequestDispatcher | AddressTranslator, BlockAllocator, MetaRecovery |
| FR-7.3 | 멀티 네임스페이스 | **보류** (mock 단계 단일 고정) | 실물 HIL 교체 시 RequestDispatcher 확장 |
| FR-7.4 | SMART/수명 보고·EOL | HealthMonitor | BlockAllocator·BadBlockHandler(데이터 소스) |
| FR-8.1 | read count 기반 reclaim | ReadReclaimer | BlockAllocator(read count), DataRelocator(실행) |
| FR-8.2 | RBER/patrol 기반 reclaim | ReadReclaimer | JobScheduler(patrol 중재), DataRelocator(실행) |
| FR-8.3 | 읽기 실패 에스컬레이션 | ReadErrorHandler | ReadReclaimer(복구 후 이동 등록) |
| FR-8.4 | 메타데이터 자체 보호 | MetaRecovery | — |
| FR-9.1 | 동적 SLC 캐시 | SlcCacheManager | BlockAllocator(블록 모드), PageAllocator |
| FR-9.2 | SLC→TLC fold | SlcCacheManager | DataRelocator(실행), JobScheduler(idle) |

커버리지 확인: **33개 FR 중 32개 배치 완료, FR-7.3만 의도적 보류.** 모든 모듈은 1개 이상의 FR을 담당한다 (담당 FR이 없는 유령 모듈 없음).

---

## 핵심 상호작용 시나리오

### 호스트 쓰기 (정상 경로)
```
HostMock(submit) → RequestDispatcher → WriteAggregator(버퍼 적재·페이지 집계)
→ WriteAggregator ↔ PageAllocator (PBA 요청/발급 — host 스트림)
→ WriteAggregator → NandMock(program, OOB에 P2L 동봉)
→ 완료 수신 → WriteAggregator → AddressTranslator(L2P 원자 갱신)
   → BlockAllocator(VPC 갱신) + MetaRecovery(journal)
→ WriteAggregator → RequestDispatcher(완료) → HostMock(on_complete/ack)
※ 전 과정이 하나의 host-write Job으로 JobScheduler 루프 위에서 실행된다.
※ ack는 program·매핑 갱신 후 — FR-6.3("ack된 쓰기는 유실 불가")이 요구하는 write-through 의미론.
```

### GC 1회전
```
BlockAllocator(free 수위 저하 통지) → GarbageCollector(victim 선정) → JobScheduler(실행권 획득)
→ DataRelocator: 원본 valid 판독 → PageAllocator(GC 스트림 PBA 발급) → 재기록
   → AddressTranslator 갱신 시 "매핑이 아직 원본을 가리킬 때만" CAS 갱신 (race 방어, FR-3.3)
→ BlockAllocator(원본 블록 erase·반납, P/E 증가)
```

### 읽기 실패 복구
```
NandMock(ecc_result = UECC 보고) → ReadErrorHandler(retry → soft → RAID 순 에스컬레이션)
→ 성공: 데이터 반환 + ReadReclaimer(해당 블록 reclaim 큐 등록)
→ 실패: UECC 보고 (silent corruption 불허)
```

### SPO 복구 (부팅)
```
MetaRecovery: 최신 유효 체크포인트 탐색·로드
→ 오픈 블록 목록 확보(체크포인트에 기록) → 각 오픈 블록 P2L 스캔
→ 쓰기 순서대로 replay (AddressTranslator의 L2P 테이블 재구성) → 쓰다 만 페이지 무효화
→ VPC/free pool 재계산 (BlockAllocator) → bad block 목록 검증 (BadBlockHandler) → 서비스 개시
```

---

## 모듈 간 의존 규칙

- **DataRelocator만이 "이동"을 실행한다.** GC/WearLeveler/ReadReclaimer/SlcCacheManager은 이동 요청(소스 블록, 사유, 목적 스트림)만 발행한다.
- **BlockAllocator만이 블록 상태를 변경한다.** 타 모듈은 조회와 요청(할당/반납)만 가능.
- **AddressTranslator의 매핑 갱신은 단일 직렬화 지점**을 통과한다 (호스트 쓰기 vs DataRelocator 이동의 race가 여기서 해소됨).
- **모든 NAND 명령은 Job으로서 JobScheduler 실행 루프를 통해서만 발행된다.** 모듈은 Job을 생성·등록할 뿐 실행 컨텍스트는 JobScheduler가 단독 소유한다. Job은 NAND 경계에서 suspend/resume한다.
- **mock 경계 인터페이스(submit/on_complete, nand_read/program/erase) 밖의 경로로 mock과 통신하지 않는다** — 실물 HIL/FIL 교체 가능성 보장.
- **MetaRecovery은 각 모듈의 영속 대상을 콜백 인터페이스로 수집**한다 — 새 모듈 추가 시 checkpoint/restore 콜백 구현이 의무.

## Mock 경계 인터페이스 (FTL이 의존하는 계약)

**실제 구현 대상은 FTL의 15개 모듈(RequestDispatcher ~ JobScheduler)뿐이다.** HostMock/NandMock의 모듈 구성은 위 "모듈 정의 및 FR 매핑" 참조. FTL은 아래 계약에만 의존한다.

```
// 상단 경계 — HostMock → FTL (RequestDispatcher가 수용)
submit(cmd)            // cmd = {op: R|W|TRIM|FLUSH|FORMAT, lba, len, data?}
on_complete(cb)        // 완료 콜백 (status, data?)

// 하단 경계 — FTL → NandMock
nand_read(pba) -> {data, oob, ecc_result}      // ecc_result: 정정 비트 수 | UECC → ReadErrorHandler 입력
nand_program(pba, data, oob) -> status         // fail 시 BadBlockHandler의 grown BB 경로 트리거
nand_erase(blk) -> status
```

FTL은 이 계약에만 의존하므로, 추후 실제 HIL/FIL로 교체해도 FTL 수정은 없어야 한다 (인터페이스 뒤 구현만 교체). 부수 이점: 전체가 일반 프로세스로 빌드되므로 수천 회 SPO 반복 같은 시나리오 테스트를 CI에서 결정적으로 수행할 수 있다.

## 결정 사항

- **미완성 superpage 처리 = padding (2026-12-13 결정)**: Flush/FUA(FR-2.4) 시 superpage가 다 차지 않았으면 빈 슬롯을 더미 데이터로 채워(padding) 완성된 superpage로 program한다. GC 이동의 마지막 partial superpage도 동일. partial stripe(plane별 write pointer 어긋남 허용)는 채택하지 않음 — 관리 단순성을 우선, padding으로 인한 공간 낭비·WAF 증가는 감수.
- **GC·reclaim·static WL의 처리 단위 = superblock (2026-12-13 결정)**: victim 선정 지표(VPC)·valid 이동·erase 모두 superblock 단위로 수행한다. 근거: ① 쓰기가 superpage 스트라이핑으로 멤버에 균등 적재되므로 invalid도 superblock 단위로 대칭 분포 — 블록 단위 victim의 정밀함에 실익이 없음, ② 회수 단위 = 할당 단위 — 블록 하나만 비워도 8-plane superblock을 조립하기 전까지는 쓸 수 없으므로, superblock 단위 회수만이 즉시 사용 가능한 재고를 만든다, ③ 장부 단일화 — VPC 1개·victim 판단 1회·erase 일괄. 블록 단위로 남는 것은 물리 이력(P/E·read count·bad 여부)뿐이며, reclaim처럼 트리거가 블록에서 발화하는 경우 블록 메타의 owner_sb 역포인터로 superblock에 승격해 처리한다. 자료구조 상세: [data_structures.md](data_structures.md).
  - 따라붙는 성능 명제: 물리 배치는 쓰기 패턴과 무관하게 동일(항상 superpage 순차 적재)하고, 패턴의 차이는 ① 즉시 비용 = L2P dirty 세그먼트 수(맵 flush), ② 지연 비용 = overwrite 시 invalid의 뭉침/분산 → victim VPC 분포 → GC 재기록량(WAF)으로 나타난다. hot/cold·스트림 분리(FR-2.3)는 ②의 invalid를 다시 뭉치게 하려는 장치다.

## 미결(추후 결정) 사항

- GC victim 정책 플러그인 인터페이스의 입력 범위 (VPC만 vs VPC+age+P/E)
- MetaRecovery journal 방식: 전용 journal 블록 vs P2L-only (TTR 한도와 함께 결정, FR-6.5)
- FDP/Streams 도입 시 PageAllocator 스트림 확장 방식 (07번 설계 노트 참조)
- HMB 지원 여부에 따른 AddressTranslator의 L2P 테이블 캐시 계층 구조
- FR-7.3 멀티 네임스페이스: mock 단계에서는 단일 네임스페이스 고정, 실물 HIL 교체 시 RequestDispatcher 확장으로 재도입
- NandMock 지오메트리 파라미터 (채널/다이/플레인/블록/페이지 크기) 및 Timing 타이밍 값
