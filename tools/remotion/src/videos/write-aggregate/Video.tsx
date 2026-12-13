import React from 'react';
import {AbsoluteFill, Sequence, interpolate, useCurrentFrame} from 'remotion';
import type {VideoDef} from '../../arch/types';
import {Title} from '../../arch/ArchVideo';
import {ACTIVE, Caption, Cell, FILLED, Label, PageBadge} from '../../arch/dataviz';
import {GEO} from '../../arch/geometry';

/**
 * A1 — 쓰기 경로를 4장면으로 분해 (장면 분할 + 페이지 배지).
 *  ① 집계: logical page(4KB, LPN) × 4 = NAND page(16KB)
 *  ② superpage 조립: NAND page 8개를 die·plane 슬롯에 스트라이핑 배치 (FR-2.2)
 *  ③ 분배 program: 8개 plane의 같은 page offset(pg0)에 동시 program
 *  ④ 오픈 블록 append: write pointer가 pg0→pg1→… 순차 전진, full → close
 *     (구 SuperblockLifecycle의 open/append/close 내용 흡수)
 */

// ─── 장면 길이 ───
const A1 = 150, A2 = 120, A3 = 150, A4 = 190;
const DURATION = A1 + A2 + A3 + A4;

// 공통 지오메트리 — SLOT_CX 정렬축 (전 데이터 영상 공유)
const PAGE_W = 140;
const DIE_W = 350;
const DIE_X = (d: number) => 230 + d * (DIE_W + 20);
const PLANE_W = PAGE_W + 20;
const PLANE_X = (d: number, pl: number) => DIE_X(d) + 10 + pl * (PLANE_W + 10);
const SLOT_CX = (p: number) => PLANE_X(Math.floor(p / GEO.PLANES), p % GEO.PLANES) + PLANE_W / 2;

const SceneTitle: React.FC<{n: number; text: string}> = ({n, text}) => (
  <Label x={240} y={180} size={26} color="#e2e8f0" weight={700}>
    장면 {n}/4 — {text}
  </Label>
);

// 집계 밴드 — NAND page 8개 × LPN 슬롯 4개
const AggBand: React.FC<{y: number; chunkOn: (i: number) => boolean}> = ({y, chunkOn}) => (
  <g>
    {Array.from({length: GEO.SP_PAGES}, (_, p) => {
      const labelOn = chunkOn(p * 4 + 3);
      return (
        <g key={p}>
          <Cell x={SLOT_CX(p) - PAGE_W / 2} y={y} w={PAGE_W} h={60} stroke="#64748b" rx={8} />
          {labelOn ? (
            <Label x={SLOT_CX(p)} y={y + 81} size={14} anchor="middle" color="#93c5fd">
              NAND page {p}
            </Label>
          ) : null}
          {Array.from({length: GEO.CHUNKS_PER_PAGE}, (_, s) => {
            const on = chunkOn(p * 4 + s);
            return (
              <Cell key={s} x={SLOT_CX(p) - PAGE_W / 2 + 6 + s * 33} y={y + 6} w={29} h={48}
                fill={on ? FILLED : 'none'} opacity={on ? 1 : 0.5} />
            );
          })}
        </g>
      );
    })}
  </g>
);

// superpage 밴드 — D{d}P{p} 슬롯 8개
const SpBand: React.FC<{y: number; placed: (p: number) => boolean}> = ({y, placed}) => (
  <g>
    {Array.from({length: GEO.SP_PAGES}, (_, p) => {
      const on = placed(p);
      return (
        <g key={p}>
          <Cell x={SLOT_CX(p) - PAGE_W / 2} y={y} w={PAGE_W} h={70}
            fill={on ? FILLED : 'none'} stroke={on ? ACTIVE : '#64748b'} rx={8} />
          <Label x={SLOT_CX(p)} y={y + 43} size={17} anchor="middle"
            color={on ? '#0f172a' : '#64748b'} weight={700}>
            D{Math.floor(p / GEO.PLANES)}P{p % GEO.PLANES}
          </Label>
        </g>
      );
    })}
  </g>
);

// die4×plane2 밴드 — pg0/pg1/⋮ 행 포함
const DieBand: React.FC<{
  y: number; pg0: (p: number) => boolean; pg1?: (p: number) => boolean;
  closed?: boolean; pg1Label?: string;
}> = ({y, pg0, pg1, closed, pg1Label}) => {
  const PLANE_Y = y + 30;
  const border = closed ? '#fb923c' : '#34d399';
  return (
    <g>
      {Array.from({length: GEO.DIES}, (_, d) => (
        <g key={d}>
          <Cell x={DIE_X(d)} y={y} w={DIE_W} h={200} stroke={pg0(d * 2) || closed ? border : '#475569'} rx={10} />
          <Label x={DIE_X(d) + DIE_W / 2} y={y + 22} size={16} color={border} weight={700} anchor="middle">Die {d}</Label>
          {Array.from({length: GEO.PLANES}, (_, pl) => {
            const p = d * GEO.PLANES + pl;
            const lit0 = pg0(p);
            const lit1 = pg1 ? pg1(p) : false;
            return (
              <g key={pl}>
                <Cell x={PLANE_X(d, pl)} y={PLANE_Y} w={PLANE_W} h={160} stroke="#64748b" rx={8} />
                <Label x={SLOT_CX(p)} y={PLANE_Y + 20} size={13} anchor="middle" color="#94a3b8">Plane {pl}</Label>
                <Cell x={PLANE_X(d, pl) + 10} y={PLANE_Y + 28} w={PAGE_W} h={28}
                  fill={lit0 ? FILLED : 'none'} stroke={lit0 ? ACTIVE : '#475569'} rx={4} />
                <Label x={SLOT_CX(p)} y={PLANE_Y + 47} size={13} anchor="middle"
                  weight={700} color={lit0 ? '#0f172a' : '#94a3b8'}>
                  {lit0 ? 'pg0 ✓ sp#1' : 'pg0'}
                </Label>
                <Cell x={PLANE_X(d, pl) + 10} y={PLANE_Y + 62} w={PAGE_W} h={28}
                  fill={lit1 ? FILLED : 'none'} stroke={lit1 ? ACTIVE : '#334155'} rx={4} />
                <Label x={SLOT_CX(p)} y={PLANE_Y + 81} size={13} anchor="middle"
                  weight={700} color={lit1 ? '#0f172a' : '#94a3b8'}>
                  {lit1 ? 'pg1 ✓ sp#2' : (pg1Label ?? 'pg1')}
                </Label>
                <Label x={SLOT_CX(p)} y={PLANE_Y + 128} size={13} anchor="middle" color="#64748b">
                  ⋮ pg2 ~ pg{GEO.BLOCK_PAGES - 1}
                </Label>
              </g>
            );
          })}
        </g>
      ))}
    </g>
  );
};

// ─── 장면 1: 집계 ───
const SceneAgg: React.FC = () => {
  const t = useCurrentFrame();
  return (
    <g>
      <SceneTitle n={1} text="집계 — logical page(4KB) × 4 = NAND page(16KB)" />
      <Label x={240} y={330} size={17} color="#94a3b8">
        HOST에서 4KB(logical page, LPN) 쓰기가 유입 — NAND는 16KB 미만으로 program할 수 없으므로 4개씩 모은다 (FR-2.1)
      </Label>
      <AggBand y={420} chunkOn={(i) => t >= 20 + i * 3} />
      <Label x={240} y={600} size={16} color={t >= 120 ? '#e2e8f0' : '#334155'} weight={700}>
        NAND page 8개 완성 — 이제 어느 die·plane에 쓸지 배치한다 (다음 장면)
      </Label>
    </g>
  );
};

// ─── 장면 2: superpage 조립 ───
const SceneAsm: React.FC = () => {
  const t = useCurrentFrame();
  const placed = (p: number) => t >= 15 + p * 9;
  return (
    <g>
      <SceneTitle n={2} text="superpage 조립 — die4×plane2 슬롯에 스트라이핑 배치 (FR-2.2)" />
      <AggBand y={245} chunkOn={() => true} />
      {Array.from({length: GEO.SP_PAGES}, (_, p) =>
        placed(p) ? (
          <line key={p} x1={SLOT_CX(p)} y1={338} x2={SLOT_CX(p)} y2={520}
            stroke="#64748b" strokeWidth={2} strokeDasharray="4 4" />
        ) : null
      )}
      <SpBand y={525} placed={placed} />
      <Label x={240} y={660} size={16} color={t >= 90 ? '#e2e8f0' : '#334155'} weight={700}>
        NAND page p → die ⌊p/2⌋ · plane p%2 — 8개 묶음 = superpage 128KB (병렬성의 단위)
      </Label>
    </g>
  );
};

// ─── 장면 3: 분배 program ───
const SceneDist: React.FC = () => {
  const t = useCurrentFrame();
  const progP = interpolate(t, [25, 50], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  return (
    <g>
      <SceneTitle n={3} text="동시 program — 8개 plane의 같은 page offset(pg0)에 (FR-2.2)" />
      <SpBand y={245} placed={() => true} />
      {progP > 0
        ? Array.from({length: GEO.SP_PAGES}, (_, p) => (
            <line key={p} x1={SLOT_CX(p)} y1={320}
              x2={SLOT_CX(p)} y2={320 + (430 - 320) * progP}
              stroke={ACTIVE} strokeWidth={4} strokeLinecap="round" />
          ))
        : null}
      <DieBand y={400} pg0={(p) => t >= 55} />
      <Label x={240} y={660} size={16} color={t >= 70 ? '#e2e8f0' : '#334155'} weight={700}>
        plane 8개의 같은 page offset(pg0) 묶음 = superpage — 8 × 16KB가 한 번에 program된다
      </Label>
    </g>
  );
};

// ─── 장면 4: 오픈 블록 append → full → close (구 SuperblockLifecycle) ───
const SceneAppend: React.FC = () => {
  const t = useCurrentFrame();
  const sp2P = interpolate(t, [30, 52], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const closed = t >= 130;
  const spCount = t < 90 ? 2 : Math.min(GEO.BLOCK_PAGES, 2 + Math.floor((t - 90) * 40));
  return (
    <g>
      <SceneTitle n={4} text="오픈 블록 append — write pointer 순차 전진, full → close" />
      {t >= 30 && t < 60
        ? Array.from({length: GEO.SP_PAGES}, (_, p) => (
            <line key={p} x1={SLOT_CX(p)} y1={250}
              x2={SLOT_CX(p)} y2={250 + (360 - 250) * sp2P}
              stroke={ACTIVE} strokeWidth={4} strokeLinecap="round" />
          ))
        : null}
      <Label x={240} y={240} size={16} color={t < 60 ? ACTIVE : '#64748b'} weight={700}>
        다음 superpage(#2) 도착 — 같은 블록의 pg1에 append (건너뛰기·되돌아가기 금지, 순차 program)
      </Label>
      <DieBand y={330} pg0={() => true} pg1={() => t >= 55} closed={closed}
        pg1Label={t < 55 ? 'pg1 ◀ write pointer' : undefined} />
      {t >= 90 && !closed ? (
        <Label x={960} y={600} size={17} anchor="middle" color={ACTIVE} weight={700}>
          superpage #{spCount} … write pointer가 pg{Math.min(GEO.BLOCK_PAGES - 1, spCount - 1)}까지 전진 (중간에 쉬었다 이어 써도 됨 — 오픈 블록)
        </Label>
      ) : null}
      {closed ? (
        <g>
          <Label x={960} y={600} size={20} anchor="middle" color="#fb923c" weight={700}>
            pg{GEO.BLOCK_PAGES - 1}까지 가득 참 → CLOSE — erase 전까지 이 블록엔 더 못 쓴다
          </Label>
          <Label x={960} y={636} size={15} anchor="middle" color="#94a3b8">
            이후 overwrite가 쌓이면 invalid 누적 → GC victim 후보 (→ GC 영상으로 이어짐)
          </Label>
          <Label x={960} y={670} size={14} anchor="middle" color="#64748b">
            ※ Flush/FUA로 중간에 닫아야 하면 미완성 superpage의 빈 슬롯을 padding으로 채워 close (결정 사항)
          </Label>
        </g>
      ) : null}
    </g>
  );
};

// ─── 조립 ───
const CAPTIONS: {at: number; text: string}[] = [
  {at: 0, text: 'host 4KB(logical page) 쓰기 유입 — 4개 집계 = NAND page 16KB (FR-2.1)'},
  {at: A1, text: '완성된 NAND page 8개를 superpage 슬롯에 스트라이핑 배치 — die4×plane2 (FR-2.2)'},
  {at: A1 + A2, text: 'superpage 128KB → 8개 plane의 같은 page offset(pg0)에 동시 program'},
  {at: A1 + A2 + A3, text: '오픈 블록: write pointer가 pg0→pg1→… 순차 append — full이면 close, Flush 시엔 padding으로 조기 close'},
];

const WriteAggregateView: React.FC = () => {
  const frame = useCurrentFrame();
  let ci = 0;
  CAPTIONS.forEach((c, i) => { if (frame >= c.at) ci = i; });
  const sceneIdx = frame < A1 ? 1 : frame < A1 + A2 ? 2 : frame < A1 + A2 + A3 ? 3 : 4;
  return (
    <AbsoluteFill style={{backgroundColor: '#0f172a'}}>
      <svg width="100%" height="100%" viewBox="0 0 1920 1080">
        <Title frame={frame} title="Write — 집계 · superpage · 분배 program · append/close"
          subtitle="FR-2.1 · FR-2.2 — logical page 4KB(매핑 단위) · NAND page 16KB(program 단위) · superpage 128KB" />
        <PageBadge n={sceneIdx} total={4} />
        <Sequence from={0} durationInFrames={A1} layout="none"><SceneAgg /></Sequence>
        <Sequence from={A1} durationInFrames={A2} layout="none"><SceneAsm /></Sequence>
        <Sequence from={A1 + A2} durationInFrames={A3} layout="none"><SceneDist /></Sequence>
        <Sequence from={A1 + A2 + A3} durationInFrames={A4} layout="none"><SceneAppend /></Sequence>
        <Caption index={ci} total={CAPTIONS.length} text={CAPTIONS[ci].text} />
      </svg>
    </AbsoluteFill>
  );
};

export const writeAggregateVideo: VideoDef = {
  id: 'WriteAggregate',
  durationInFrames: DURATION,
  component: WriteAggregateView,
  defaultProps: {},
};
