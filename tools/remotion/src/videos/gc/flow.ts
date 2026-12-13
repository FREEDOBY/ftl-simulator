import type {FlowSpec} from '../../arch/types';

/**
 * 동적뷰 — GC superpage 이동 Job 1개 (FR-3).
 * Job 단위는 superpage 이동 1회 — "GC 1회전"은 GarbageCollector가
 * 이동 Job을 반복 등록하는 방식으로 분해된다 (job_scheduler_design §1).
 */
export const gcFlow: FlowSpec = {
  id: 'GcFlow',
  title: 'GC — 모듈·Job 흐름 (superpage 이동 Job 1개)',
  subtitle: 'FR-3 — 트리거 → 정책 → Job 등록 → 디스패치 → 실행 · 데이터/맵 관점은 GcMapFlow 참조',
  steps: [
    {from: 'BlockAllocator', to: 'GarbageCollector', label: 'free 부족', note: 'free block 수위 저하 통지 → GC 기동 (FR-3.1)'},
    {from: 'GarbageCollector', to: 'JobScheduler', label: 'Job 등록', note: 'victim 선정(Greedy/Cost-Benefit, FR-3.2) 후 superpage 이동 Job 등록 — 1회전 = Job 반복 등록'},
    {from: 'JobScheduler', to: 'DataRelocator', label: '디스패치', note: 'free 수위 연동 동적 가중치로 GC Job 실행 (FR-3.4), 임계 이하면 urgent-GC'},
    {from: 'DataRelocator', to: 'NandMock', label: 'read', note: 'victim valid NAND page 판독 발행 → JOB_WAIT_NAND suspend'},
    {from: 'NandMock', to: 'JobScheduler', label: '완료 이벤트', note: 'pending_nand 0 → ready 복귀'},
    {from: 'JobScheduler', to: 'DataRelocator', label: 'resume', note: '상태머신 다음 전이 — 재기록 단계로'},
    {from: 'DataRelocator', to: 'PageAllocator', label: 'PBA 요청', note: 'GC 전용 스트림에서 기록 위치 요청 (FR-2.3)'},
    {from: 'PageAllocator', to: 'DataRelocator', label: '발급', note: 'host 스트림과 분리된 PBA 발급'},
    {from: 'DataRelocator', to: 'NandMock', label: 'program', note: '새 위치에 재기록 발행 → suspend'},
    {from: 'NandMock', to: 'JobScheduler', label: '완료 이벤트', note: 'program 완료 — ready 복귀'},
    {from: 'JobScheduler', to: 'DataRelocator', label: 'resume', note: '매핑 갱신 단계로'},
    {from: 'DataRelocator', to: 'AddressTranslator', label: 'CAS 갱신', note: '매핑이 원본일 때만 갱신 — 이동 중 호스트 쓰기 race 방어 (FR-3.3)'},
    {from: 'DataRelocator', to: 'BlockAllocator', label: '원본 반납', note: 'victim erase·free pool 반환·P/E 증가 — 블록 상태 변경은 BlockAllocator 단독'},
  ],
};
