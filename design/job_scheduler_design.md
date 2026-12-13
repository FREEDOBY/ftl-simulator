# JobScheduler 상세 설계 — Job/Descriptor 실행 모델

module_architecture.md의 "중앙 실행 엔진" 원칙을 구체화한다.
FTL의 모든 작업은 descriptor로 만들어 큐에 등록되고, JobScheduler의 단일 이벤트 루프가
run-to-completion 협조 스케줄링으로 실행한다. 선점 없음, 동적 할당 없음.

---

## 1. 처리 단위 (Job Granularity)

단위 결정 기준은 **"루프 점유 시간"** 이다. 너무 크면 호스트 latency 스파이크(FR-3.4 위반),
너무 작으면 descriptor 오버헤드가 실작업을 초과한다.

| 작업 | Job 1개의 단위 | 등록 주체 |
|------|----------------|-----------|
| 호스트 쓰기/읽기/trim | 명령 1건 | RequestDispatcher |
| flush | 명령 1건 (버퍼 drain 상태머신) | RequestDispatcher |
| GC / fold / reclaim / static WL 이동 | **superpage 이동 1회** — "1회전" 아님 | GarbageCollector / SlcCacheManager / ReadReclaimer / WearLeveler |
| patrol read | 블록 1개 스캔 | ReadReclaimer |
| 체크포인트 | 메타 세그먼트 1개 기록 | MetaRecovery |
| grown BB rebuild | 블록 1개 재기록 | BadBlockHandler |

큰 논리 작업(GC 1회전)은 정책 모듈이 **이동 Job을 반복 등록**하는 방식으로 분해한다.
victim 선정 같은 CPU-only 판단도 Job이다 (NAND를 안 쓰면 CONTINUE/DONE으로 끝날 뿐).

## 2. 상태머신 규약 (step 계약)

Job은 상태머신이다. 실행 단위는 **상태 전이 1회 = 다음 NAND 명령 발행까지의 CPU 작업**.

```c
typedef enum { JOB_CONTINUE, JOB_WAIT_NAND, JOB_DONE } step_result_t;

step_result_t step(job_desc_t* job);
```

| 반환 | 의미 | 스케줄러 동작 |
|------|------|---------------|
| `JOB_CONTINUE` | CPU 작업 남음 | ready 큐 재삽입 (다른 Job에 양보) |
| `JOB_WAIT_NAND` | NAND 명령 발행함 | suspend — 완료 이벤트가 깨움 |
| `JOB_DONE` | 작업 종료 | `on_done` 콜백 호출, descriptor 반납 |

규약:
- step()은 **블로킹 금지** — NAND 대기, busy-wait, 긴 루프 모두 금지. 긴 CPU 작업(매핑 스캔 등)은 ctx에 진행 오프셋을 저장하고 CONTINUE로 쪼갠다.
- step() 안에서 NAND req를 1개 이상 발행할 수 있다 (superpage 스트라이핑 → 다이별 N개).
- 상태는 descriptor(ctx)에만 저장한다. 전역/정적 변수에 Job별 상태 저장 금지 (동시 Job 다수).

## 3. Descriptor 구조 — 2종 분리

Job(일)과 NAND request(명령)는 **1:N** 관계이므로 descriptor를 분리한다.

```c
// Job Descriptor — "무슨 일"
typedef struct job_desc {
    job_class_t   cls;           // HOST_WR/HOST_RD/FLUSH/GC/WL/RECLAIM/FOLD/PATROL/META/BBR
    job_state_t   state;         // 모듈 정의 상태머신의 현재 상태
    step_fn       step;          // 상태머신 핸들러 (모듈이 제공)
    void*         ctx;           // LBA 범위, victim/target 블록, 버퍼, 진행 오프셋 등
    uint16_t      pending_nand;  // 미완료 NAND req 수 — 0이 되면 resume
    nand_status_t nand_err;      // 집계된 실패 상태 (resume 시 상태머신이 분기)
    callback_t    on_done;       // 완료 통지 대상
    list_node_t   qnode;         // 큐 체이닝 (침입형 리스트)
} job_desc_t;

// NAND Request Descriptor — "어느 NAND 명령"
typedef struct {
    nand_op_t    op;             // READ / PROGRAM / ERASE
    pba_t        pba;
    void*        buf;
    oob_t        oob;            // P2L 등 (FR-6.2)
    job_desc_t*  owner;          // 완료 시 깨울 Job
    nand_status_t status;        // ecc_result / fail (ReadErrorHandler·BadBlockHandler 입력)
} nand_req_t;
```

### 풀 할당 (malloc 금지)

- 두 descriptor 모두 **고정 크기 풀**에서 할당/반납. 펌웨어 이식성 + 결정성.
- 풀 고갈 = 등록 거부 = **자연스러운 backpressure**:
  - job pool 고갈 → RequestDispatcher가 호스트 수용 중단 (큐 깊이 제한)
  - nand_req pool 고갈 → step()이 CONTINUE로 물러났다 재시도
- 풀 크기는 클래스별 예약분을 둔다 — **GC/META용 예약 필수** (호스트 Job이 풀을 다 먹으면
  free block을 만들 GC Job을 등록 못 하는 교착 방지. FR-3.1의 "쓰기 영구 블로킹 금지"와 직결).

## 4. 큐 구조와 메인 루프

```
ready 큐:   클래스별 FIFO — [HOST_FG] [FLUSH] [GC] [WL] [RECLAIM] [FOLD] [PATROL] [META]
이벤트 큐:  NAND 완료 이벤트 (nand_req* 반환)
suspend:    별도 큐 없음 — WAIT_NAND Job은 어디에도 없고, pending_nand==0이 되는 순간 ready로
```

```c
while (running) {
    drain_events();                 // 완료 이벤트 소진: owner->pending_nand--,
                                    //   실패면 owner->nand_err 집계, 0이 되면 ready 삽입
    job_desc_t* job = pick();       // §5 정책
    if (!job) { idle_tick(); continue; }   // idle 감지 → 배경 승격 (FR-3.5)
    switch (job->step(job)) {
        case JOB_CONTINUE:  enqueue_ready(job); break;
        case JOB_WAIT_NAND: /* 아무것도 안 함 — 이벤트가 깨움 */ break;
        case JOB_DONE:      job->on_done(job); free_desc(job); break;
    }
}
```

단일 루프(단일 스레드)이므로 큐에 락이 필요 없고, **실행이 결정적**이다 —
NandMock 이벤트 순서만 고정하면 SPO 주입 시점 재현·회귀 테스트가 가능하다.

## 5. 디스패치 정책 (pick)

2단계 정책. 이것이 FR-3.4(스로틀링)의 실현체다.

1. **Strict priority**: `HOST_FG`, `FLUSH`는 항상 우선.
2. **Weighted round-robin** (배경 클래스): 가중치는 고정이 아니라 **수위 연동 동적**:

| 신호 | 가중치 변화 |
|------|-------------|
| free block 수위 ↓ | GC ↑. 임계 이하면 **urgent-GC 단계** — HOST_FG보다 우선 (free 고갈 교착 방지, FR-3.1) |
| reclaim 큐 길이 / RBER 추세 ↑ | RECLAIM ↑ (FR-8.1/8.2) |
| SLC 캐시 수위 ↑ | FOLD ↑ (FR-9.2) |
| P/E 편차 soft/hard 임계 | WL ↑ (FR-4.3) |
| idle 감지 (ready 큐 공백 지속) | FOLD/PATROL/META/배경 GC 승격 (FR-3.5) |

기아 방지: 배경 클래스 각각에 최소 보장 슬롯(1/N tick)을 둔다 — patrol 순회 주기 보장(FR-8.2).

## 6. Quiesce (배수)

체크포인트 정합 시점·flush·안전 종료에 필요한 공통 프리미티브.

```
quiesce(scope):
  1. scope에 해당하는 클래스의 신규 디스패치 중단
  2. 해당 Job들의 pending_nand가 전부 0이 될 때까지 drain_events()만 반복
  3. 완료 — 호출자(MetaRecovery 등)가 정합 스냅샷 작업 수행 후 resume
```

- flush(FR-2.4): HOST_WR 클래스 quiesce → 버퍼 영속화 → ack
- 체크포인트(FR-6.1): 매핑 변경을 만드는 클래스 quiesce → 스냅샷 → resume
- SPO 복구는 반대로 **부팅 시 Job 풀이 빈 상태에서 시작** — 미완 Job은 복구 대상이 아니라
  "ack 안 된 쓰기"로 자연 소멸 (FR-6.3 의미론과 일치)

## 7. 모듈 책임 경계 (재확인)

- **모듈** = Job 생성자 + step 상태머신 제공자. 실행 흐름을 소유하지 않는다.
- **JobScheduler** = 큐·루프·정책·quiesce. 상태머신의 내용(비즈니스 로직)을 모른다.
- **NandMock 경계**: nand_req 발행/완료 이벤트만 — step() 밖에서 NAND 접근 금지.
- race 처리(FR-3.3)는 여전히 AddressTranslator의 단일 직렬화 지점에서 — 단일 루프라
  step() 간 선점이 없으므로 "갱신 비교-교환"은 상태 전이 안에서 원자적이다.

## 8. 미결 사항

- 멀티코어 확장 시 루프 분할 기준 (다이 그룹별? 클래스별?) — mock 단계는 단일 루프 고정
- urgent-GC 진입/해제 히스테리시스 값 (NFR 문서와 함께)
- 풀 크기·클래스별 예약 비율 산정 (워크로드 시뮬레이션 후)
- nand_req 레벨 다이 큐잉(동일 다이 직렬화)을 JobScheduler가 할지 NandMock(Timing)이 할지
