import React from 'react';
import {AbsoluteFill, Sequence, useCurrentFrame} from 'remotion';
import type {VideoDef} from '../../arch/types';
import {Title} from '../../arch/ArchVideo';
import {ACTIVE, Caption, Cell, FILLED, Label, PageBadge} from '../../arch/dataviz';
import {GEO} from '../../arch/geometry';

/**
 * A2 — superblock 조립을 4장면으로 분해 (장면 분할 + 페이지 배지).
 *  ① plane별 free pool: BlockAllocator가 단독 소유 — 블록은 plane 단위 재고
 *  ② 조립: PageAllocator가 plane당 1개(저P/E 우선)를 받아 superblock 구성,
 *     bad 자리는 같은 plane의 대체 블록으로 흡수 (data_structures.md §3)
 *  ③ 구성표 & PPN: 간접 계층은 superblock당 엔트리 8개뿐 — L2P엔 실주소,
 *     읽기는 구성표를 거치지 않는다 (존재 이유 = bad 흡수)
 *  ④ 해체·복귀: erase 후 멤버 8개가 각자 plane 풀로 — 초기 가지런함은 우연
 */

// ─── 장면 길이 ───
const A1 = 140, A2 = 180, A3 = 160, A4 = 180;
const DURATION = A1 + A2 + A3 + A4;

// 공통 지오메트리 — SLOT_CX 정렬축 (전 데이터 영상 공유)
const PAGE_W = 140;
const DIE_W = 350;
const DIE_X = (d: number) => 230 + d * (DIE_W + 20);
const PLANE_W = PAGE_W + 20;
const PLANE_X = (d: number, pl: number) => DIE_X(d) + 10 + pl * (PLANE_W + 10);
const SLOT_CX = (p: number) => PLANE_X(Math.floor(p / GEO.PLANES), p % GEO.PLANES) + PLANE_W / 2;

const SceneTitle: React.FC<{n: number; text: string}> = ({n, text}) => (
  <Label x={240} y={180} size={30} color="#e2e8f0" weight={700}>
    장면 {n}/4 — {text}
  </Label>
);

// ─── 데이터 (결정적 예시) ───
type Blk = {b: number; pe: number; bad?: boolean};
// plane 8개(D0P0…D3P1)의 free pool — D2P0엔 bad 블록이 끼어 있다
const POOLS: Blk[][] = [
  [{b: 12, pe: 1}, {b: 30, pe: 4}, {b: 7, pe: 6}],
  [{b: 3, pe: 2}, {b: 19, pe: 5}, {b: 44, pe: 7}],
  [{b: 25, pe: 1}, {b: 11, pe: 3}, {b: 50, pe: 6}],
  [{b: 8, pe: 2}, {b: 61, pe: 4}, {b: 33, pe: 5}],
  [{b: 9, pe: 0, bad: true}, {b: 21, pe: 2}, {b: 40, pe: 5}],
  [{b: 14, pe: 1}, {b: 55, pe: 3}, {b: 28, pe: 6}],
  [{b: 37, pe: 2}, {b: 6, pe: 4}, {b: 48, pe: 7}],
  [{b: 2, pe: 1}, {b: 59, pe: 3}, {b: 16, pe: 5}],
];
const PICK = [0, 0, 0, 0, 1, 0, 0, 0]; // plane별 선택 index — D2P0는 bad(B9)를 건너뛴 대체
const SB_ID = 7;

// erase 후 복귀: P/E +1, 복귀 위치는 plane마다 제각각 (뒤섞임의 시각화)
const RETURN_POS = [2, 0, 1, 2, 0, 1, 2, 0];
const AFTER_POOLS: {list: Blk[]; retIdx: number}[] = POOLS.map((pool, p) => {
  const rest = pool.filter((_, i) => i !== PICK[p]);
  const retIdx = RETURN_POS[p] % (rest.length + 1);
  const list = [...rest];
  list.splice(retIdx, 0, {...pool[PICK[p]], pe: pool[PICK[p]].pe + 1});
  return {list, retIdx};
});

// ─── plane별 free pool 밴드 (die4×plane2) ───
type CellMode = 'free' | 'bad' | 'picked' | 'taken' | 'returned';
const PoolBand: React.FC<{
  y: number;
  pools: Blk[][];
  mode: (p: number, i: number, blk: Blk) => CellMode;
  ownerLabel?: boolean;
}> = ({y, pools, mode, ownerLabel}) => {
  const PLANE_Y = y + 30;
  return (
    <g>
      {ownerLabel ? (
        <Label x={DIE_X(0) - 14} y={y + 120} size={22} color="#93c5fd" weight={700} anchor="end">
          BlockAllocator{' '}소유
        </Label>
      ) : null}
      {Array.from({length: GEO.DIES}, (_, d) => (
        <g key={d}>
          <Cell x={DIE_X(d)} y={y} w={DIE_W} h={212} stroke="#475569" rx={10} />
          <Label x={DIE_X(d) + DIE_W / 2} y={y + 22} size={22} color="#94a3b8" weight={700} anchor="middle">Die {d}</Label>
          {Array.from({length: GEO.PLANES}, (_, pl) => {
            const p = d * GEO.PLANES + pl;
            return (
              <g key={pl}>
                <Cell x={PLANE_X(d, pl)} y={PLANE_Y} w={PLANE_W} h={172} stroke="#64748b" rx={8} />
                <Label x={SLOT_CX(p)} y={PLANE_Y + 24} size={22} anchor="middle" color="#94a3b8">
                  Plane {pl}
                </Label>
                {pools[p].map((blk, i) => {
                  const m = mode(p, i, blk);
                  const cy = PLANE_Y + 32 + i * 38;
                  const stroke =
                    m === 'bad' ? '#f87171' : m === 'picked' ? ACTIVE :
                    m === 'returned' ? '#34d399' : m === 'taken' ? '#334155' : '#64748b';
                  const fill = m === 'picked' ? FILLED : 'none';
                  const txt =
                    m === 'bad' ? '#f87171' : m === 'picked' ? '#0f172a' :
                    m === 'returned' ? '#34d399' : m === 'taken' ? '#334155' : '#cbd5e1';
                  return (
                    <g key={i} opacity={m === 'taken' ? 0.45 : 1}>
                      <Cell x={PLANE_X(d, pl) + 10} y={cy} w={PAGE_W} h={34} fill={fill} stroke={stroke} rx={4} />
                      <Label x={SLOT_CX(p)} y={cy + 25} size={22} anchor="middle" weight={700} color={txt}>
                        {m === 'bad' ? `B${blk.b} ✕ BAD` : m === 'taken' ? `B${blk.b} 할당됨` : `B${blk.b} · P/E ${blk.pe}`}
                      </Label>
                    </g>
                  );
                })}
                <Label x={SLOT_CX(p)} y={PLANE_Y + 166} size={22} anchor="middle" color="#64748b">⋮</Label>
              </g>
            );
          })}
        </g>
      ))}
    </g>
  );
};

// ─── superblock 슬롯 밴드 (조립 결과) ───
const SbBand: React.FC<{y: number; placed: (p: number) => boolean; closed?: boolean}> = ({y, placed, closed}) => {
  const border = closed ? '#fb923c' : ACTIVE;
  const complete = Array.from({length: GEO.SP_PAGES}, (_, p) => placed(p)).every(Boolean);
  const left = SLOT_CX(0) - PAGE_W / 2 - 16;
  const right = SLOT_CX(GEO.SP_PAGES - 1) + PAGE_W / 2 + 16;
  return (
    <g>
      <rect x={left} y={y - 40} width={right - left} height={136} rx={12} fill="none"
        stroke={border} strokeWidth={2.5} strokeDasharray={complete || closed ? undefined : '8 5'} />
      <Label x={left + 16} y={y - 14} size={22} color={border} weight={700}>
        SB#{SB_ID} — superblock (plane당 블록 1개 × 8)
        {closed ? ' · CLOSED' : complete ? ' · 조립 완료' : ' · 조립 중…'}
      </Label>
      {Array.from({length: GEO.SP_PAGES}, (_, p) => {
        const on = placed(p);
        const blk = POOLS[p][PICK[p]];
        return (
          <g key={p}>
            <Cell x={SLOT_CX(p) - PAGE_W / 2} y={y} w={PAGE_W} h={82}
              fill={on ? FILLED : 'none'} stroke={on ? border : '#64748b'} rx={8} />
            <Label x={SLOT_CX(p)} y={y + 35} size={22} anchor="middle"
              color={on ? '#0f172a' : '#64748b'} weight={700}>
              {on ? `B${blk.b}` : '?'}
            </Label>
            <Label x={SLOT_CX(p)} y={y + 66} size={22} anchor="middle" color={on ? '#1e293b' : '#475569'}>
              D{Math.floor(p / GEO.PLANES)}P{p % GEO.PLANES}
            </Label>
          </g>
        );
      })}
    </g>
  );
};

// ─── 장면 1: plane별 free pool ───
const ScenePool: React.FC = () => {
  const t = useCurrentFrame();
  return (
    <g>
      <SceneTitle n={1} text="재고는 plane별 물리 블록 — BlockAllocator의 free pool" />
      <Label x={240} y={330} size={22} color="#94a3b8">
        free 상태는 "조립 안 된 낱개 블록"이다 — superblock 재고를 미리 쌓아두지 않는다. P/E는 블록마다 제각각, bad는 명단으로 걸러진다
      </Label>
      <PoolBand y={400} pools={POOLS} ownerLabel
        mode={(p, i, blk) => (blk.bad && t >= 50 ? 'bad' : 'free')} />
      <Label x={240} y={680} size={22} color={t >= 80 ? '#e2e8f0' : '#334155'} weight={700}>
        쓰기용 오픈 superblock이 필요해지는 순간 — PageAllocator가 조립을 시작한다 (다음 장면)
      </Label>
    </g>
  );
};

// ─── 장면 2: 조립 — plane당 1개, 저P/E 우선, bad 대체 ───
const SceneAssemble: React.FC = () => {
  const t = useCurrentFrame();
  const placed = (p: number) => t >= 20 + p * 13;
  return (
    <g>
      <SceneTitle n={2} text="조립 — PageAllocator가 plane당 1개씩 받아 superblock 구성" />
      <SbBand y={245} placed={placed} />
      {Array.from({length: GEO.SP_PAGES}, (_, p) =>
        placed(p) ? (
          <line key={p} x1={SLOT_CX(p)} y1={345} x2={SLOT_CX(p)} y2={430}
            stroke="#64748b" strokeWidth={2} strokeDasharray="4 4" />
        ) : null
      )}
      <PoolBand y={435} pools={POOLS}
        mode={(p, i, blk) => {
          if (blk.bad) return 'bad';
          if (i === PICK[p]) return placed(p) ? 'taken' : t >= 10 + p * 13 ? 'picked' : 'free';
          return 'free';
        }} />
      <Label x={240} y={700} size={22} color={t >= 85 ? '#fbbf24' : '#334155'} weight={700}>
        각 plane에서 저P/E 블록 우선 선택 = dynamic WL 주입점 (FR-4.2)
      </Label>
      <Label x={240} y={734} size={22} color={t >= 115 ? '#f87171' : '#334155'} weight={700}>
        D2P0의 B9는 BAD — 같은 plane의 B21로 대체 조립: bad block은 여기서 흡수된다
      </Label>
    </g>
  );
};

// ─── 장면 3: 구성표 — 간접 계층은 얇다 (PPN·P2L 상세는 BlockReplace 영상) ───
const SceneTable: React.FC = () => {
  const t = useCurrentFrame();
  const TX = 260, TY = 300, ROW_H = 46;
  return (
    <g>
      <SceneTitle n={3} text="구성표 — superblock당 엔트리 8개짜리 표 하나가 간접 계층의 전부" />
      {/* 좌: superblock 구성표 (PageAllocator 소유) */}
      <Label x={TX} y={TY - 18} size={22} color="#93c5fd" weight={700}>superblock 구성표 (PageAllocator 소유 · 필수 영속화)</Label>
      <Cell x={TX} y={TY} w={740} h={ROW_H * 5 + 16} stroke="#475569" rx={10} />
      <Label x={TX + 20} y={TY + 34} size={22} color="#e2e8f0" weight={700}>SB#{SB_ID}</Label>
      {Array.from({length: GEO.SP_PAGES}, (_, p) => {
        const blk = POOLS[p][PICK[p]];
        const on = t >= 15 + p * 6;
        const col = p % 2, row = Math.floor(p / 2);
        const x = TX + 130 + col * 300, y = TY + 58 + row * ROW_H;
        const sub = p === 4; // D2P0 — bad 대체 자리
        return on ? (
          <Label key={p} x={x} y={y} size={22} color={sub ? '#f87171' : '#cbd5e1'} weight={sub ? 700 : 400}>
            D{Math.floor(p / GEO.PLANES)}P{p % GEO.PLANES} → PBN {blk.b}{sub ? ' (B9 대체)' : ''}
          </Label>
        ) : null;
      })}
      <Label x={TX} y={TY + 300} size={22} color={t >= 50 ? '#cbd5e1' : '#334155'}>
        값 = plane 내 물리 블록 번호(PBN) = 블록 주소 — PPN의 block 필드에 그대로 들어간다 →
      </Label>
      <Label x={TX} y={TY + 330} size={22} color={t >= 70 ? '#94a3b8' : '#334155'}>
        쓰는 시점은 조립·배치 때뿐 — bad 자리를 대체 블록으로 메우는 유일한 간접 계층
      </Label>
      {/* 우: 구성표가 쓰기 경로에만 있는 이유 — 요점만 (상세는 BlockReplace 영상) */}
      <g opacity={t >= 60 ? 1 : 0.2}>
        <Cell x={1060} y={TY} w={620} h={200} stroke="#475569" rx={12} />
        <Label x={1090} y={TY + 42} size={22} color="#e2e8f0" weight={700}>
          쓰기 때: 구성표가 고른 PBN이 PPN에 박힌다
        </Label>
        <Label x={1090} y={TY + 78} size={22} color="#94a3b8">
          예: D2P0 쓰기 → l2p[LPN] = B21 실주소
        </Label>
        <Label x={1090} y={TY + 126} size={22} color="#e2e8f0" weight={700}>
          읽기 때: 구성표를 거치지 않고 실주소 직행
        </Label>
        <Label x={1090} y={TY + 162} size={22} color="#94a3b8">
          → "L2P는 bad를 모른다" — 읽기 비용 0
        </Label>
      </g>
      <Label x={1060} y={TY + 240} size={22} color={t >= 100 ? '#64748b' : '#334155'}>
        ※ 블록을 비울 때 주인 LPN을 찾는 법(P2L 역방향)은
      </Label>
      <Label x={1060} y={TY + 270} size={22} color={t >= 100 ? '#64748b' : '#334155'}>
        별도 영상 BlockReplace에서 다룬다
      </Label>
      <Label x={960} y={740} size={22} anchor="middle" color={t >= 130 ? '#fbbf24' : '#334155'} weight={700}>
        페이지 단위 매핑이 아니다 — superblock당 블록 번호 8개, 그게 전부 (data_structures.md §3)
      </Label>
    </g>
  );
};

// ─── 장면 4: 해체·복귀 — 가지런함은 첫 조립의 우연 ───
const SceneRecycle: React.FC = () => {
  const t = useCurrentFrame();
  const erased = t >= 60;
  const returned = (p: number) => t >= 75 + p * 8;
  return (
    <g>
      <SceneTitle n={4} text="GC → erase → 멤버 8개는 각자 plane 풀로 복귀" />
      <g opacity={erased ? 0.35 : 1}>
        <SbBand y={262} placed={() => !erased} closed />
      </g>
      <Label x={960} y={216} size={22} anchor="middle" color={erased ? '#64748b' : '#fb923c'} weight={700}>
        {erased ? 'erase 완료 — SB#7 구성표 해제, owner_sb 무효화' : 'closed → invalid 누적 → GC victim → valid 이동 후 erase'}
      </Label>
      {Array.from({length: GEO.SP_PAGES}, (_, p) =>
        returned(p) ? (
          <line key={p} x1={SLOT_CX(p)} y1={362} x2={SLOT_CX(p)} y2={430}
            stroke="#34d399" strokeWidth={2} strokeDasharray="4 4" />
        ) : null
      )}
      <PoolBand y={435} pools={AFTER_POOLS.map(({list, retIdx}, p) =>
        returned(p) ? list : list.filter((_, i) => i !== retIdx))}
        mode={(p, i, blk) => {
          if (blk.bad) return 'bad';
          return returned(p) && i === AFTER_POOLS[p].retIdx ? 'returned' : 'free';
        }} />
      <Label x={240} y={700} size={22} color={t >= 140 ? '#34d399' : '#334155'} weight={700}>
        복귀 위치·시점은 superblock마다 제각각 + P/E는 +1씩 어긋난다 — 풀은 번호가 아니라 마모 순서로 섞인다
      </Label>
      <Label x={240} y={734} size={22} color={t >= 160 ? '#e2e8f0' : '#334155'} weight={700}>
        다음 조립은 이 섞인 풀에서 저P/E 우선으로 — 초기의 가지런한 구성은 유지되는 성질이 아니라 첫 조립의 우연이다
      </Label>
    </g>
  );
};

// ─── 조립 ───
const CAPTIONS: {at: number; text: string}[] = [
  {at: 0, text: 'free 재고는 plane별 낱개 블록 — superblock은 미리 만들어두지 않는다 (BlockAllocator 단독 소유)'},
  {at: A1, text: '오픈 필요 시점에 조립: plane당 1개 저P/E 우선 + bad 자리는 같은 plane 대체 블록 (PageAllocator)'},
  {at: A1 + A2, text: '간접 계층 = superblock당 엔트리 8개 구성표뿐 — PPN엔 실주소, 읽기는 직행 (P2L 역방향은 BlockReplace 영상)'},
  {at: A1 + A2 + A3, text: 'erase 후 멤버는 각자 풀로 흩어진다 — 몇 사이클이면 구성은 마모 순서로 뒤섞인다'},
];

const SuperblockAssemblyView: React.FC = () => {
  const frame = useCurrentFrame();
  let ci = 0;
  CAPTIONS.forEach((c, i) => { if (frame >= c.at) ci = i; });
  const sceneIdx = frame < A1 ? 1 : frame < A1 + A2 ? 2 : frame < A1 + A2 + A3 ? 3 : 4;
  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#0f172a',
        scale: 1.007,
        translate: '7px 0px'
      }}
    >
      <svg width="100%" height="100%" viewBox="0 0 1920 1080">
        <Title frame={frame} title="Superblock 조립 — plane별 free pool · 구성표 · 해체/복귀"
          subtitle="BlockAllocator(블록 공급) · PageAllocator(조립·구성표) — design/data_structures.md §2·§3" />
        <PageBadge n={sceneIdx} total={4} />
        <Sequence from={0} durationInFrames={A1} layout="none"><ScenePool /></Sequence>
        <Sequence from={A1} durationInFrames={A2} layout="none"><SceneAssemble /></Sequence>
        <Sequence from={A1 + A2} durationInFrames={A3} layout="none"><SceneTable /></Sequence>
        <Sequence from={A1 + A2 + A3} durationInFrames={A4} layout="none"><SceneRecycle /></Sequence>
        <Caption index={ci} total={CAPTIONS.length} text={CAPTIONS[ci].text} />
      </svg>
    </AbsoluteFill>
  );
};

export const superblockAssemblyVideo: VideoDef = {
  id: 'SuperblockAssembly',
  durationInFrames: DURATION,
  component: SuperblockAssemblyView,
  defaultProps: {},
};
