import React from 'react';
import {AbsoluteFill, Sequence, interpolate, useCurrentFrame} from 'remotion';
import type {VideoDef} from '../../arch/types';
import {Title} from '../../arch/ArchVideo';
import {ACTIVE, Caption, Cell, FILLED, INVALID, Label, PageBadge} from '../../arch/dataviz';

/**
 * B2 — 쓰기 1건이 만드는 메타 갱신 체인을 3장면으로 분해.
 *  ① L2P·VPC 갱신 (MapWriteScenarios의 표 골격 재사용 — 요약 수준)
 *  ② journal 버퍼 적재 — SPO 복구의 재료 (FR-6.2)
 *  ③ 임계치 도달 → NAND 메타 영역 flush
 * 전제: LPN 100의 새 데이터가 Blk B(0x7B04)에 program 완료된 직후.
 */

// ─── 장면 길이 ───
const M1 = 140, M2 = 110, M3 = 130;
const DURATION = M1 + M2 + M3;

const SceneTitle: React.FC<{n: number; text: string}> = ({n, text}) => (
  <Label x={240} y={180} size={26} color="#e2e8f0" weight={700}>
    장면 {n}/3 — {text}
  </Label>
);

// L2P 표 발췌 (LPN 99~101) — swapped 시 100번 행이 교체됨
const L2pExcerpt: React.FC<{x: number; y: number; swapped: boolean; hot: boolean}> = ({x, y, swapped, hot}) => {
  const rows = [
    {lpn: 99, ppn: 'BlkA·pg3·o3'},
    {lpn: 100, ppn: swapped ? 'BlkB·pg0·o0' : 'BlkA·pg4·o0'},
    {lpn: 101, ppn: 'BlkC·pg1·o2'},
  ];
  return (
    <g>
      <Cell x={x} y={y} w={120} h={30} stroke="#64748b" rx={4} fill="#1e293b" />
      <Cell x={x + 120} y={y} w={280} h={30} stroke="#64748b" rx={4} fill="#1e293b" />
      <Label x={x + 60} y={y + 21} size={14} anchor="middle" color="#e2e8f0" weight={700}>LPN (index)</Label>
      <Label x={x + 260} y={y + 21} size={14} anchor="middle" color="#e2e8f0" weight={700}>PPN (값, 4B)</Label>
      {rows.map((r, i) => {
        const isTarget = r.lpn === 100;
        const stroke = isTarget && hot ? ACTIVE : '#475569';
        return (
          <g key={r.lpn}>
            <Cell x={x} y={y + 34 + i * 38} w={120} h={34} stroke={stroke} rx={4} />
            <Cell x={x + 120} y={y + 34 + i * 38} w={280} h={34} stroke={stroke} rx={4}
              fill={isTarget && swapped ? 'rgba(251,191,36,0.15)' : 'none'} />
            <Label x={x + 60} y={y + 57 + i * 38} size={14} anchor="middle" color="#cbd5e1">{r.lpn}</Label>
            <Label x={x + 260} y={y + 57 + i * 38} size={14} anchor="middle"
              color={isTarget && swapped ? ACTIVE : '#93c5fd'} weight={700}>
              {r.ppn}
            </Label>
          </g>
        );
      })}
    </g>
  );
};

// ─── 장면 1: L2P·VPC 갱신 ───
const SceneMeta: React.FC = () => {
  const t = useCurrentFrame();
  const swapped = t >= 40;
  const vpcA = t >= 75;
  const vpcB = t >= 100;
  return (
    <g>
      <SceneTitle n={1} text="쓰기 1건 → 메타 2종이 함께 움직인다: L2P · VPC" />
      <Label x={240} y={265} size={17} color="#94a3b8">
        전제: LPN 100의 새 데이터가 Blk B(pg0·o0)에 program 완료 — 이제 메타가 따라와야 한다
      </Label>
      <Label x={240} y={318} size={16} color="#e2e8f0" weight={700}>① L2P 표 — l2p[100] 원자적 교체 (단일 직렬화 지점, FR-1.2)</Label>
      <L2pExcerpt x={240} y={335} swapped={swapped} hot={swapped && t < 70} />
      {swapped ? (
        <Label x={680} y={430} size={15} color={ACTIVE}>← BlkA·pg4 → BlkB·pg0 교체 — 구버전은 이 순간 invalid</Label>
      ) : null}

      <Label x={1100} y={318} size={16} color="#e2e8f0" weight={700}>② VPC — 양쪽 블록이 동시에 갱신 (BlockAllocator)</Label>
      <Cell x={1100} y={340} w={330} h={110} stroke={vpcA ? INVALID : '#475569'} rx={10} />
      <Label x={1265} y={375} size={17} anchor="middle" color="#cbd5e1" weight={700}>Blk A (구버전 위치)</Label>
      <Label x={1265} y={415} size={19} anchor="middle" color={vpcA ? '#f87171' : '#94a3b8'} weight={700}>
        VPC 5 {vpcA ? '→ 4 (invalid +1)' : ''}
      </Label>
      <Cell x={1470} y={340} w={330} h={110} stroke={vpcB ? ACTIVE : '#475569'} rx={10} />
      <Label x={1635} y={375} size={17} anchor="middle" color="#cbd5e1" weight={700}>Blk B (신규 위치)</Label>
      <Label x={1635} y={415} size={19} anchor="middle" color={vpcB ? '#34d399' : '#94a3b8'} weight={700}>
        VPC 5 {vpcB ? '→ 6 (valid +1)' : ''}
      </Label>
      <Label x={240} y={560} size={16} color={vpcB ? '#e2e8f0' : '#334155'} weight={700}>
        이 셋(L2P·VPC×2)은 항상 한 세트로 움직인다 — 어긋나면 데이터 정합성 깨짐. 그런데 전부 DRAM이다 → SPO에 날아간다 (다음 장면)
      </Label>
    </g>
  );
};

// ─── 장면 2: journal 적재 ───
const JOURNAL = ['L87→BlkC·2·1', 'L512→BlkA·7·3', 'L33→BlkB·0·2', 'L7→BlkD·1·0'];
const SceneJournal: React.FC = () => {
  const t = useCurrentFrame();
  const added = t >= 40;
  return (
    <g>
      <SceneTitle n={2} text="journal 적재 — DRAM 메타를 복구 가능하게 만드는 기록 (FR-6.2)" />
      <Label x={240} y={265} size={17} color="#94a3b8">
        방금의 변경(l2p[100] = BlkB·pg0·o0)을 journal 버퍼에 한 줄 추가 — SPO 후 체크포인트 이후 변경분을 재생(replay)하는 재료
      </Label>
      <Label x={240} y={330} size={16} color="#e2e8f0" weight={700}>journal 버퍼 (MetaRecovery 소유, DRAM)</Label>
      {Array.from({length: 6}, (_, i) => {
        const occupied = i < 4 || (i === 4 && added);
        const isNew = i === 4 && added;
        return (
          <g key={i}>
            <Cell x={240 + i * 250} y={350} w={230} h={60}
              stroke={isNew ? ACTIVE : '#64748b'} rx={8}
              fill={occupied ? (isNew ? 'rgba(251,191,36,0.2)' : 'rgba(232,121,249,0.12)') : 'none'} />
            {occupied ? (
              <Label x={240 + i * 250 + 115} y={386} size={14} anchor="middle"
                color={isNew ? ACTIVE : '#f0abfc'} weight={isNew ? 700 : 400}>
                {isNew ? 'L100→BlkB·0·0' : JOURNAL[i]}
              </Label>
            ) : (
              <Label x={240 + i * 250 + 115} y={386} size={13} anchor="middle" color="#475569">(빈 슬롯)</Label>
            )}
          </g>
        );
      })}
      {added ? (
        <Label x={240 + 4 * 250 + 115} y={440} size={14} anchor="middle" color={ACTIVE} weight={700}>▲ 방금 추가</Label>
      ) : null}
      <Label x={240} y={540} size={15} color={t >= 70 ? '#94a3b8' : '#334155'}>
        journal 한 줄 = "어느 LPN이 어디로 갔나" — 체크포인트(주기적 전체 스냅샷) 사이의 증분 기록
      </Label>
      <Label x={240} y={572} size={15} color={t >= 90 ? '#94a3b8' : '#334155'}>
        아직 DRAM에만 있다 — 버퍼가 차면 NAND로 내려야 비로소 SPO에 안전해진다 (다음 장면)
      </Label>
    </g>
  );
};

// ─── 장면 3: journal flush ───
const SceneFlush: React.FC = () => {
  const t = useCurrentFrame();
  const full = t >= 25;
  const flushP = interpolate(t, [55, 80], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const flushed = t >= 85;
  return (
    <g>
      <SceneTitle n={3} text="임계치 도달 → NAND 메타 영역에 flush" />
      <Label x={240} y={330} size={16} color="#e2e8f0" weight={700}>
        journal 버퍼 {full && !flushed ? '— 6/6 가득 참!' : flushed ? '— flush 후 비워짐' : ''}
      </Label>
      {Array.from({length: 6}, (_, i) => (
        <g key={i}>
          <Cell x={240 + i * 180} y={350} w={160} h={56}
            stroke={full && !flushed ? ACTIVE : '#64748b'} rx={8}
            fill={!flushed ? 'rgba(232,121,249,0.12)' : 'none'} />
          {!flushed ? (
            <Label x={240 + i * 180 + 80} y={384} size={12} anchor="middle" color="#f0abfc">
              {i === 4 ? 'L100→BlkB·0·0' : i === 5 ? 'L260→BlkB·0·1' : JOURNAL[i]}
            </Label>
          ) : null}
        </g>
      ))}
      {flushP > 0 ? (
        <line x1={1330} y1={378} x2={1330 + 120 * flushP} y2={378}
          stroke={ACTIVE} strokeWidth={5} strokeLinecap="round" />
      ) : null}
      <Cell x={1470} y={344} w={330} h={70} stroke={flushed ? '#34d399' : '#475569'} rx={10}
        fill={flushed ? 'rgba(52,211,153,0.15)' : 'none'} />
      <Label x={1635} y={386} size={17} anchor="middle" color="#34d399" weight={700}>NAND 메타 영역</Label>
      <Label x={240} y={500} size={15} color={t >= 60 ? '#94a3b8' : '#334155'}>
        flush 조건: 버퍼 임계치 도달 · Flush/FUA 명령 · 체크포인트 시점 — 이것도 NAND 쓰기다 (메타 WAF의 일부)
      </Label>
      {flushed ? (
        <g>
          <rect x={240} y={560} width={1480} height={110} rx={12} fill="#1e293b" />
          <Label x={980} y={604} size={19} anchor="middle" color="#e2e8f0" weight={700}>
            SPO 복구 = 마지막 체크포인트 로드 + journal replay → L2P 재구성 → VPC/free 재계산 (FR-6.3)
          </Label>
          <Label x={980} y={640} size={15} anchor="middle" color="#94a3b8">
            ack된 쓰기는 이 체계 덕에 유실되지 않는다 — journal에 없는 쓰기는 ack도 안 된 쓰기
          </Label>
        </g>
      ) : null}
    </g>
  );
};

// ─── 조립 ───
const CAPTIONS: {at: number; text: string}[] = [
  {at: 0, text: '쓰기 1건 = L2P 교체 + 양쪽 블록 VPC 갱신 — 한 세트, 전부 DRAM (FR-1.2)'},
  {at: M1, text: '변경분을 journal 버퍼에 적재 — SPO 복구 replay의 재료 (FR-6.2)'},
  {at: M1 + M2, text: '버퍼 임계치 → NAND 메타 영역 flush — 이제야 SPO에 안전, 복구는 체크포인트+replay (FR-6.3)'},
];

const MetaUpdateView: React.FC = () => {
  const frame = useCurrentFrame();
  let ci = 0;
  CAPTIONS.forEach((c, i) => { if (frame >= c.at) ci = i; });
  const sceneIdx = frame < M1 ? 1 : frame < M1 + M2 ? 2 : 3;
  return (
    <AbsoluteFill style={{backgroundColor: '#0f172a'}}>
      <svg width="100%" height="100%" viewBox="0 0 1920 1080">
        <Title frame={frame} title="Map ②  쓰기 1건의 메타 갱신 체인 — L2P · VPC · journal"
          subtitle="FR-1.2 · FR-6.2 · FR-6.3 — 세 자료구조의 일관성이 FTL 정확성의 핵심" />
        <PageBadge n={sceneIdx} total={3} />
        <Sequence from={0} durationInFrames={M1} layout="none"><SceneMeta /></Sequence>
        <Sequence from={M1} durationInFrames={M2} layout="none"><SceneJournal /></Sequence>
        <Sequence from={M1 + M2} durationInFrames={M3} layout="none"><SceneFlush /></Sequence>
        <Caption index={ci} total={CAPTIONS.length} text={CAPTIONS[ci].text} />
      </svg>
    </AbsoluteFill>
  );
};

export const metaUpdateVideo: VideoDef = {
  id: 'MetaUpdate',
  durationInFrames: DURATION,
  component: MetaUpdateView,
  defaultProps: {},
};
