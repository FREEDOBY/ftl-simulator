import type {FlowSpec} from '../../arch/types';

/**
 * 동적뷰 — 호스트 쓰기 정상 경로 (FR-1, 2, 6).
 * 전 과정이 하나의 host-write Job으로 JobScheduler 루프 위에서 실행된다:
 * 등록 → 디스패치(HOST_FG strict priority) → NAND 경계 suspend → 완료 이벤트 resume → DONE.
 * ack는 program·매핑 갱신 후 (FR-6.3 write-through 의미론).
 */
export const hostWriteFlow: FlowSpec = {
  id: 'HostWriteFlow',
  title: 'Use Case: Host Write (정상 경로)',
  subtitle: 'FR-1 · FR-2 · FR-6 — host-write Job (등록 → 디스패치 → suspend/resume)',
  steps: [
    {from: 'HostMock', to: 'RequestDispatcher', label: 'submit', note: '변환된 내부 요청(write) 수신'},
    {from: 'RequestDispatcher', to: 'JobScheduler', label: 'Job 등록', note: 'host-write Job을 HOST_FG ready 큐에 등록 (명령 1건 = Job 1개)'},
    {from: 'JobScheduler', to: 'WriteAggregator', label: '디스패치', note: 'strict priority — HOST_FG 최우선. step() 실행: 버퍼 적재, logical page(4K)를 NAND page(16K)로 집계 (FR-2.1)'},
    {from: 'WriteAggregator', to: 'PageAllocator', label: 'PBA 요청', note: 'host 스트림 오픈 블록에 기록 위치 요청'},
    {from: 'PageAllocator', to: 'WriteAggregator', label: '발급', note: '스트라이핑 배치로 PBA 발급 (FR-2.2/2.3)'},
    {from: 'WriteAggregator', to: 'NandMock', label: 'program', note: 'OOB에 P2L 동봉하여 program 발행 (FR-6.2) → JOB_WAIT_NAND suspend'},
    {from: 'NandMock', to: 'JobScheduler', label: '완료 이벤트', note: 'drain_events: pending_nand 감소, 0이 되면 ready 복귀'},
    {from: 'JobScheduler', to: 'WriteAggregator', label: 'resume', note: '상태머신 다음 전이 실행 — 매핑 갱신 단계로'},
    {from: 'WriteAggregator', to: 'AddressTranslator', label: '매핑 갱신', note: 'L2P 원자적 갱신 (FR-1.2)'},
    {from: 'AddressTranslator', to: 'BlockAllocator', label: 'VPC', note: '구버전 invalid 처리, valid page count 갱신'},
    {from: 'AddressTranslator', to: 'MetaRecovery', label: 'journal', note: '매핑 변경분 journal 기록 (FR-6.2)'},
    {from: 'WriteAggregator', to: 'RequestDispatcher', label: 'JOB_DONE', note: 'on_done 콜백 — descriptor 반납'},
    {from: 'RequestDispatcher', to: 'HostMock', label: 'ack', note: 'on_complete — ack된 쓰기는 SPO에도 보존 (FR-6.3)'},
  ],
};
