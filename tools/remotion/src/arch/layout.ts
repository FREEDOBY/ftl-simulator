import type {ArchModule} from './types';

/**
 * 전 영상 공통 고정 배치 (1920x1080).
 * 정적뷰는 이 전체를 조립해 보여주고, 동적뷰는 전체를 깔아둔 채
 * 유스케이스 참여 모듈만 활성화한다. 좌표를 바꾸면 모든 영상에 반영됨.
 */
export const NODE_W = 280;
export const NODE_H = 72;

const ENTRY = '#38bdf8'; // 진입
const FG = '#a78bfa'; // 전경
const BG = '#fb923c'; // 배경·횡단
const BASE = '#f472b6'; // 기반
const META = '#e879f9';
const MOCK = '#34d399';

export const MODULES: ArchModule[] = [
  {id: 'HostMock', label: 'HostMock', sub: 'Workload · Verifier · AckTracker', x: 960, y: 190, row: 0, color: MOCK, w: 1100},

  {id: 'RequestDispatcher', label: 'RequestDispatcher', sub: '요청 분배', x: 750, y: 310, row: 1, color: ENTRY},
  {id: 'HealthMonitor', label: 'HealthMonitor', sub: 'SMART·EOL', x: 1170, y: 310, row: 1, color: ENTRY},

  {id: 'AddressTranslator', label: 'AddressTranslator', sub: 'L2P 매핑', x: 330, y: 430, row: 2, color: FG},
  {id: 'WriteAggregator', label: 'WriteAggregator', sub: '쓰기 집계', x: 750, y: 430, row: 2, color: FG},
  {id: 'PageAllocator', label: 'PageAllocator', sub: '배치·PBA 발급', x: 1170, y: 430, row: 2, color: FG},
  {id: 'SlcCacheManager', label: 'SlcCacheManager', sub: 'SLC 캐시 운용', x: 1590, y: 430, row: 2, color: FG},

  {id: 'GarbageCollector', label: 'GarbageCollector', sub: 'GC 정책', x: 330, y: 550, row: 3, color: BG},
  {id: 'WearLeveler', label: 'WearLeveler', sub: '마모 평준화', x: 750, y: 550, row: 3, color: BG},
  {id: 'ReadReclaimer', label: 'ReadReclaimer', sub: '읽기 열화 재기록', x: 1170, y: 550, row: 3, color: BG},
  {id: 'DataRelocator', label: 'DataRelocator', sub: '공용 이동 엔진', x: 1590, y: 550, row: 3, color: BG},

  {id: 'BlockAllocator', label: 'BlockAllocator', sub: '블록 할당·상태', x: 330, y: 670, row: 4, color: BASE},
  {id: 'BadBlockHandler', label: 'BadBlockHandler', sub: '불량 블록 처리', x: 750, y: 670, row: 4, color: BASE},
  {id: 'MetaRecovery', label: 'MetaRecovery', sub: '메타 영속·복구', x: 1170, y: 670, row: 4, color: META},
  {id: 'ReadErrorHandler', label: 'ReadErrorHandler', sub: '읽기 에러 복구', x: 1590, y: 670, row: 4, color: BASE},

  {id: 'JobScheduler', label: 'JobScheduler', sub: '백그라운드 QoS 중재 — 횡단', x: 960, y: 790, row: 5, color: BG, w: 1100},

  {id: 'NandMock', label: 'NandMock', sub: 'NandModel · ErrorInject · PowerCut · Timing', x: 960, y: 890, row: 6, color: MOCK, w: 1100},
];

export const moduleById: Record<string, ArchModule> = Object.fromEntries(
  MODULES.map((m) => [m.id, m])
);

/** 경계 인터페이스 라벨 (정적뷰 표시용) */
export const BOUNDARIES = [
  {y: 251, text: 'submit(cmd) / on_complete', row: 1},
  {y: 841, text: 'nand_read / nand_program / nand_erase', row: 6},
];
