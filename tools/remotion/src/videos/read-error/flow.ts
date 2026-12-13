import type {FlowSpec} from '../../arch/types';

/**
 * 동적뷰 — 읽기 실패 에스컬레이션 복구 (FR-8.3).
 * host-read도 Job이다: NAND 완료 이벤트의 nand_err(UECC)로 resume 시
 * 상태머신이 ReadErrorHandler 에스컬레이션으로 분기한다.
 * 복구 후 reclaim 이동도 Job 등록 → 디스패치 경로를 탄다.
 */
export const readErrorFlow: FlowSpec = {
  id: 'ReadErrorFlow',
  title: 'Use Case: 읽기 실패 에스컬레이션',
  subtitle: 'FR-8.3 — retry → soft decoding → RAID → 복구 후 reclaim',
  steps: [
    {from: 'HostMock', to: 'RequestDispatcher', label: 'read', note: '읽기 요청 수신'},
    {from: 'RequestDispatcher', to: 'JobScheduler', label: 'Job 등록', note: 'host-read Job을 HOST_FG ready 큐에 등록'},
    {from: 'JobScheduler', to: 'AddressTranslator', label: '디스패치', note: 'step() 실행: LBA→PBA 변환 (FR-1.1)'},
    {from: 'AddressTranslator', to: 'NandMock', label: 'nand_read', note: 'NAND 읽기 발행 → JOB_WAIT_NAND suspend'},
    {from: 'NandMock', to: 'JobScheduler', label: '완료 이벤트(UECC)', note: 'ecc_result=UECC를 nand_err에 집계 후 ready 복귀'},
    {from: 'JobScheduler', to: 'ReadErrorHandler', label: 'resume', note: 'nand_err 분기 — 에스컬레이션 시작 (FR-8.3)'},
    {from: 'ReadErrorHandler', to: 'NandMock', label: 'retry·soft·RAID', note: 'read retry 테이블 → soft decoding → RAID 패리티(구성 시) 순 — 각 재시도도 NAND 경계에서 suspend/resume'},
    {from: 'ReadErrorHandler', to: 'RequestDispatcher', label: '데이터 반환', note: '복구 성공 — 최종 실패 시엔 UECC 보고 (silent corruption 불허)'},
    {from: 'ReadErrorHandler', to: 'ReadReclaimer', label: 'reclaim 등록', note: '복구된 블록을 reclaim 큐에 등록 (FR-8.1/8.2)'},
    {from: 'ReadReclaimer', to: 'JobScheduler', label: 'Job 등록', note: 'superpage 이동 Job 등록 (RECLAIM 클래스)'},
    {from: 'JobScheduler', to: 'DataRelocator', label: '디스패치', note: 'reclaim 큐 길이·RBER 추세 연동 가중치로 실행 — 공용 이동 엔진이 재기록'},
  ],
};
