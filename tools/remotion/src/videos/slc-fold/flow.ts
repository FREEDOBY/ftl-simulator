import type {FlowSpec} from '../../arch/types';

/**
 * 동적뷰 — SLC→TLC fold (FR-9.2).
 * SlcCacheManager는 캐시 수위로 fold Job을 등록할 뿐,
 * idle 감지·실행 시점 결정은 JobScheduler(idle_tick·동적 가중치) 소관.
 */
export const slcFoldFlow: FlowSpec = {
  id: 'SlcFoldFlow',
  title: 'Use Case: SLC → TLC Fold',
  subtitle: 'FR-9 — superpage fold Job (idle 시 승격)',
  steps: [
    {from: 'SlcCacheManager', to: 'JobScheduler', label: 'Job 등록', note: '캐시 수위 감지 → superpage 단위 fold Job 등록 (FR-9.2)'},
    {from: 'JobScheduler', to: 'DataRelocator', label: '디스패치', note: 'idle 감지(idle_tick)·SLC 수위 가중치로 FOLD 승격 — 호스트 I/O 재개 시 양보'},
    {from: 'DataRelocator', to: 'NandMock', label: 'SLC read', note: 'SLC 캐시 NAND page 판독 발행 → JOB_WAIT_NAND suspend'},
    {from: 'NandMock', to: 'JobScheduler', label: '완료 이벤트', note: 'pending_nand 0 → ready 복귀'},
    {from: 'JobScheduler', to: 'DataRelocator', label: 'resume', note: '상태머신 다음 전이 — 재기록 단계로'},
    {from: 'DataRelocator', to: 'PageAllocator', label: 'PBA 요청', note: 'fold 스트림 오픈 블록에서 기록 위치 요청 (FR-2.3)'},
    {from: 'PageAllocator', to: 'DataRelocator', label: '발급', note: 'TLC 모드 PBA 발급'},
    {from: 'DataRelocator', to: 'NandMock', label: 'TLC program', note: 'TLC 모드로 재기록(fold) 발행 → suspend'},
    {from: 'NandMock', to: 'JobScheduler', label: '완료 이벤트', note: 'program 완료 — ready 복귀'},
    {from: 'JobScheduler', to: 'DataRelocator', label: 'resume', note: '매핑 갱신 단계로'},
    {from: 'DataRelocator', to: 'AddressTranslator', label: '매핑 갱신', note: '이동분 L2P 갱신 — 데이터 무결성 검증 대상'},
    {from: 'DataRelocator', to: 'BlockAllocator', label: 'SLC 반납', note: 'SLC 블록 erase·반납 → 캐시 공간 복구 (FR-9.1) — 블록 상태 변경은 BlockAllocator 단독'},
  ],
};
