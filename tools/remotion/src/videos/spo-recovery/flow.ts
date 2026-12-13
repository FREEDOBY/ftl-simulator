import type {FlowSpec} from '../../arch/types';

/** 동적뷰 — SPO 복구 부팅 시퀀스 (FR-6). 전원 이벤트 액터는 NandMock의 PowerCut이 연기 */
export const spoRecoveryFlow: FlowSpec = {
  id: 'SpoRecoveryFlow',
  title: 'Use Case: Sudden Power-Off 복구 (부팅)',
  subtitle: 'FR-6 — ack된 쓰기는 절대 유실하지 않는다',
  steps: [
    {from: 'NandMock', to: 'MetaRecovery', label: 'SPO 후 부팅', note: '전원 이벤트 — 복구 오케스트레이션 시작 (FR-6.3)'},
    {from: 'MetaRecovery', to: 'NandMock', label: '체크포인트 로드', note: '최신 유효 체크포인트 탐색·로드 (FR-6.1)'},
    {from: 'MetaRecovery', to: 'NandMock', label: 'P2L 스캔', note: '오픈 블록 OOB 스캔 — 체크포인트 이후 변경분 수집 (FR-6.2)'},
    {from: 'MetaRecovery', to: 'AddressTranslator', label: 'replay', note: '쓰기 순서대로 L2P 재구성, 쓰다 만 페이지 무효화 (FR-6.3/6.4)'},
    {from: 'MetaRecovery', to: 'BlockAllocator', label: '재계산', note: 'VPC·free pool·P/E 파생 정보 재계산'},
    {from: 'MetaRecovery', to: 'BadBlockHandler', label: 'BB 검증', note: 'bad block 목록 복원 검증 (FR-5.3)'},
    {from: 'MetaRecovery', to: 'RequestDispatcher', label: '서비스 개시', note: 'TTR 한도 내 복구 완료 (FR-6.5)'},
  ],
};
