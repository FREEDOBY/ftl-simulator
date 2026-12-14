import React from 'react';
import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import type {VideoDef} from '../../arch/types';
import {Title} from '../../arch/ArchVideo';
import {ACTIVE, Caption, Cell, FILLED, Label, PageBadge, Phase, phaseOf} from '../../arch/dataviz';
import {GEO} from '../../arch/geometry';

/**
 * B2 — Write가 NAND에 쓰일 때의 L2P 맵 변화: 4K Seq vs 4K Random.
 * 상단은 WriteAggregate(A1)의 그림 재사용: 집계 → die4×plane2 pg0 program.
 * 하단 왼쪽은 L2P 맵을 실제 "표"로 그린다:
 *   행 = 엔트리, 열 = [ LPN (배열 index) | PPN (값, 4B) ].
 *   program될 때마다 해당 행의 PPN 칸이 '—'(unmapped)에서 실제 값으로 바뀐다.
 *   표는 8행 창으로, 갱신 중인 index를 따라 이동한다 (Seq: 순서대로 / Ran: 점프).
 * 하단 오른쪽은 세그먼트 오버뷰: 같은 테이블을 1024엔트리(4KB)씩 자른 flush 단위.
 */
const SEQ_BASE = 30;
const RAN_BASE = 240;
const SUMMARY_AT = 445;
const HIERARCHY_AT = 530; // 마무리 카드: 맵 저장 계층 + 크기 감각 (구 MapStructure 통합)
const DURATION = 680;

// 시나리오 내부 타임라인 (base 기준 상대 프레임)
const chunkT = (i: number) => 6 + i * 2; // LPN i 집계
const progT = (p: number) => 74 + p * 6; // NAND page p program
const mapT = (p: number) => 88 + p * 13; // NAND page p의 맵 갱신 시작
const entT = (i: number) => mapT(Math.floor(i / 4)) + (i % 4) * 3; // 엔트리 i 기록 (단조 증가)
const DONE_T = 195;

// WriteAggregate와 동일한 지오메트리 (SLOT_CX 정렬축 공유)
const PAGE_W = 140;
const DIE_W = 350;
const DIE_X = (d: number) => 230 + d * (DIE_W + 20);
const DIE_Y = 330;
const PLANE_W = PAGE_W + 20;
const PLANE_X = (d: number, pl: number) => DIE_X(d) + 10 + pl * (PLANE_W + 10);
const PLANE_Y = 360;
const SLOT_CX = (p: number) => PLANE_X(Math.floor(p / GEO.PLANES), p % GEO.PLANES) + PLANE_W / 2;

// L2P 표 (왼쪽) — 행 = 엔트리, 열 = LPN | PPN
const TBL_X = 232;
const COL_LPN_W = 150;
const COL_PPN_W = 280;
const ROW_H = 33;
const ROWS = 8;
const HDR_Y = 586;
const ROW_Y = (r: number) => HDR_Y + 34 + r * ROW_H;
// 세그먼트 오버뷰 (오른쪽)
const SEG_W = 130;
const SEG_X = (s: number) => 710 + s * 140;
const SEG_Y = 586;

const NUM_LPN = 8192;
const lpnsOf = (ran: boolean) =>
  Array.from({length: 32}, (_, i) => (ran ? (i * 2611 + 7) % NUM_LPN : i));
const ppnOf = (i: number) => {
  const p = Math.floor(i / 4);
  return `D${Math.floor(p / GEO.PLANES)}P${p % GEO.PLANES} · pg0 · off${i % 4}`;
};

const PHASES: Phase[] = [
  {start: SEQ_BASE, caption: '① 4K Seq Write — LBA(512B)×8 = LPN(4KB). 집계 → NAND 배치는 WriteAggregate 과정 그대로', active: []},
  {start: SEQ_BASE + progT(0), caption: 'NAND page 8개가 die4×plane2의 pg0에 program — 각 LPN의 PPN이 확정된다', active: []},
  {start: SEQ_BASE + mapT(0), caption: 'program마다 표의 해당 행 갱신: l2p[LPN] = PPN — Seq는 연속된 행을 차례로 기록', active: []},
  {start: RAN_BASE, caption: '② 4K Random Write — 물리 배치는 ①과 동일. 그러나 표의 기록 행(index)이 멀리 뛴다', active: []},
  {start: RAN_BASE + mapT(0), caption: '표 창이 갱신 index를 따라 점프 — 기록이 세그먼트 전역에 분산, dirty 세그먼트↑ (FR-1.4)', active: []},
  {start: SUMMARY_AT, caption: '같은 쓰기·같은 PPN — 차이는 표 갱신 행의 지역성 = 맵 flush(메타 쓰기) 비용', active: []},
  {start: HIERARCHY_AT, caption: '맵 저장 계층: 세그먼트 → 디렉토리(map of map) → 루트(체크포인트) · 1TB당 맵 1GB → demand loading (FR-1.4)', active: []},
];

const MapWriteScenariosView: React.FC = () => {
  const frame = useCurrentFrame();
  const pi = Math.max(0, phaseOf(frame, PHASES));

  const ran = frame >= RAN_BASE;
  const base = ran ? RAN_BASE : SEQ_BASE;
  const t = Math.max(0, frame - base);
  const lpns = lpnsOf(ran);
  const scenTitle = ran ? '② 4K Random Write' : '① 4K Sequential Write';

  // 기록 완료된 엔트리: lpn(=index) → PPN 문자열
  const written = new Map<number, string>();
  let latestE = -1;
  lpns.forEach((lpn, i) => {
    if (t >= entT(i)) {
      written.set(lpn, ppnOf(i));
      latestE = i;
    }
  });
  const latestLpn = latestE >= 0 ? lpns[latestE] : -1;
  const latestP = latestE >= 0 ? Math.floor(latestE / 4) : -1;
  const winStart = latestE >= 0 ? Math.floor(latestLpn / ROWS) * ROWS : 0;

  const dirtySegs = new Set(
    lpns.filter((_, i) => t >= entT(i)).map((l) => Math.floor(l / 1024))
  );
  const seqDirty = new Set(lpnsOf(false).map((l) => Math.floor(l / 1024))).size;
  const ranDirty = new Set(lpnsOf(true).map((l) => Math.floor(l / 1024))).size;

  return (
    <AbsoluteFill style={{backgroundColor: '#0f172a'}}>
      <svg width="100%" height="100%" viewBox="0 0 1920 1080">
        <Title frame={frame} title="Map ①  Write → NAND 배치와 L2P 표 갱신 — 4K Seq vs Random"
          subtitle="자료구조: ppn_t l2p[8192] — 표의 행 = 엔트리 · index = LPN(4KB) · 값 = PPN(4B)" />
        <PageBadge n={frame < RAN_BASE ? 1 : frame < SUMMARY_AT ? 2 : frame < HIERARCHY_AT ? 3 : 4} total={4} />

        {/* ─ 집계 밴드 (WriteAggregate ①과 동일 그리드) ─ */}
        <Label x={SLOT_CX(0) - PAGE_W / 2} y={185} size={22} color="#e2e8f0" weight={700}>
          {scenTitle} — LPN(4KB) × 4 집계 = NAND page(16KB)
        </Label>
        {Array.from({length: GEO.SP_PAGES}, (_, p) => {
          const pageLpns = lpns.slice(p * 4, p * 4 + 4);
          const labelOn = t >= chunkT(p * 4 + 3) + 4;
          return (
            <g key={p}>
              <Cell x={SLOT_CX(p) - PAGE_W / 2} y={205} w={PAGE_W} h={60} stroke="#64748b" rx={8} />
              {labelOn ? (
                ran ? (
                  <>
                    <Label x={SLOT_CX(p)} y={288} size={22} anchor="middle" color="#93c5fd">
                      {pageLpns[0]}·{pageLpns[1]}
                    </Label>
                    <Label x={SLOT_CX(p)} y={314} size={22} anchor="middle" color="#93c5fd">
                      {pageLpns[2]}·{pageLpns[3]}
                    </Label>
                  </>
                ) : (
                  <Label x={SLOT_CX(p)} y={288} size={22} anchor="middle" color="#93c5fd">
                    LPN {p * 4}–{p * 4 + 3}
                  </Label>
                )
              ) : null}
              {pageLpns.map((_, s) => {
                const on = t >= chunkT(p * 4 + s);
                return (
                  <Cell key={s} x={SLOT_CX(p) - PAGE_W / 2 + 6 + s * 33} y={211} w={29} h={48}
                    fill={on ? FILLED : 'none'} opacity={on ? 1 : 0.5} />
                );
              })}
            </g>
          );
        })}

        {/* program 화살표 — NAND page p가 자기 die·plane으로 수직 낙하 */}
        {Array.from({length: GEO.SP_PAGES}, (_, p) => {
          if (t < progT(p)) return null;
          const prog = interpolate(t, [progT(p), progT(p) + 8], [0, 1],
            {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
          return (
            <line key={p} x1={SLOT_CX(p)} y1={296}
              x2={SLOT_CX(p)} y2={296 + (PLANE_Y - 296) * prog}
              stroke={ACTIVE} strokeWidth={4} strokeLinecap="round" />
          );
        })}

        {/* ─ NAND 밴드 (WriteAggregate ③과 동일: die4 × plane2, pg0에 배치) ─ */}
        {Array.from({length: GEO.DIES}, (_, d) => (
          <g key={d}>
            <Cell x={DIE_X(d)} y={DIE_Y} w={DIE_W} h={200}
              stroke={t >= progT(d * 2) ? '#34d399' : '#475569'} rx={10} />
            <Label x={DIE_X(d) + DIE_W / 2} y={DIE_Y + 22} size={22} color="#34d399" weight={700} anchor="middle">Die {d}</Label>
            {Array.from({length: GEO.PLANES}, (_, pl) => {
              const p = d * GEO.PLANES + pl;
              const lit = t >= progT(p) + 8;
              return (
                <g key={pl}>
                  <Cell x={PLANE_X(d, pl)} y={PLANE_Y} w={PLANE_W} h={160} stroke="#64748b" rx={8} />
                  <Label x={SLOT_CX(p)} y={PLANE_Y + 24} size={22} anchor="middle" color="#94a3b8">
                    Plane {pl}
                  </Label>
                  <Cell x={PLANE_X(d, pl) + 10} y={PLANE_Y + 32} w={PAGE_W} h={32}
                    fill={lit ? FILLED : 'none'} stroke={lit ? ACTIVE : '#475569'} rx={4} />
                  <Label x={SLOT_CX(p)} y={PLANE_Y + 56} size={22} anchor="middle"
                    weight={lit ? 700 : 400} color={lit ? '#0f172a' : '#64748b'}>
                    {lit ? `D${d}P${pl}·pg0` : 'pg 0'}
                  </Label>
                  <Cell x={PLANE_X(d, pl) + 10} y={PLANE_Y + 72} w={PAGE_W} h={32} stroke="#334155" rx={4} />
                  <Label x={SLOT_CX(p)} y={PLANE_Y + 96} size={22} anchor="middle" color="#475569">pg 1</Label>
                  <Label x={SLOT_CX(p)} y={PLANE_Y + 140} size={22} anchor="middle" color="#475569">
                    ⋮ {GEO.BLOCK_PAGES}
                  </Label>
                </g>
              );
            })}
          </g>
        ))}

        {/* ─ L2P 맵 "표" — 행 = 엔트리, 열 = LPN(index) | PPN(값) ─ */}
        <Label x={TBL_X} y={566} size={22} color="#e2e8f0" weight={700}>
          L2P 맵&nbsp;&nbsp;<tspan fill="#93c5fd" fontFamily="Consolas, monospace">l2p[{NUM_LPN}]</tspan>
          &nbsp;&nbsp;창 [{winStart}..{winStart + ROWS - 1}]
        </Label>
        {/* 헤더 행 */}
        <Cell x={TBL_X} y={HDR_Y} w={COL_LPN_W} h={30} stroke="#64748b" rx={4} fill="#1e293b" />
        <Cell x={TBL_X + COL_LPN_W} y={HDR_Y} w={COL_PPN_W} h={30} stroke="#64748b" rx={4} fill="#1e293b" />
        <Label x={TBL_X + COL_LPN_W / 2} y={HDR_Y + 22} size={22} anchor="middle" color="#e2e8f0" weight={700}>LPN (index)</Label>
        <Label x={TBL_X + COL_LPN_W + COL_PPN_W / 2} y={HDR_Y + 22} size={22} anchor="middle" color="#e2e8f0" weight={700}>PPN (값, 4B)</Label>
        {/* 데이터 행 — 창은 갱신 index를 따라 이동 */}
        {Array.from({length: ROWS}, (_, r) => {
          const idx = winStart + r;
          const val = written.get(idx);
          const isLatest = idx === latestLpn && latestE >= 0;
          const rowStroke = isLatest ? ACTIVE : '#475569';
          return (
            <g key={r}>
              <Cell x={TBL_X} y={ROW_Y(r)} w={COL_LPN_W} h={ROW_H - 3} stroke={rowStroke} rx={4} />
              <Cell x={TBL_X + COL_LPN_W} y={ROW_Y(r)} w={COL_PPN_W} h={ROW_H - 3} stroke={rowStroke} rx={4}
                fill={isLatest ? 'rgba(251,191,36,0.18)' : val ? 'rgba(96,165,250,0.12)' : 'none'} />
              <Label x={TBL_X + COL_LPN_W / 2} y={ROW_Y(r) + 23} size={22} anchor="middle"
                color={isLatest ? ACTIVE : '#cbd5e1'}>{idx}</Label>
              <Label x={TBL_X + COL_LPN_W + COL_PPN_W / 2} y={ROW_Y(r) + 23} size={22} anchor="middle"
                color={isLatest ? ACTIVE : val ? '#93c5fd' : '#475569'} weight={val ? 700 : 400}>
                {val ?? '— (unmapped)'}
              </Label>
            </g>
          );
        })}
        <Label x={TBL_X + (COL_LPN_W + COL_PPN_W) / 2} y={ROW_Y(ROWS) + 18} size={22} anchor="middle" color="#475569">
          ⋮ (총 {NUM_LPN} 행)
        </Label>
        {/* 갱신 경로: plane → 표의 해당 행 */}
        {latestE >= 0 && latestLpn >= winStart && latestLpn < winStart + ROWS ? (
          <line x1={SLOT_CX(latestP)} y1={PLANE_Y + 64}
            x2={TBL_X + COL_LPN_W + COL_PPN_W + 6} y2={ROW_Y(latestLpn - winStart) + 15}
            stroke={ACTIVE} strokeWidth={1.5} strokeDasharray="4 4" opacity={0.7} />
        ) : null}

        {/* ─ 세그먼트 오버뷰 — 표를 1024행(4KB)씩 자른 flush 단위 ─ */}
        <Label x={SEG_X(0)} y={566} size={22} color="#94a3b8">
          세그먼트 = 표를 1024행(4KB)씩 자른 flush 단위 — dirty만 flush (FR-1.4)
        </Label>
        {(() => {
          // 세그먼트별 기록 수·틱 좌표 — 기록 순서대로 왼쪽부터 쌓아 누적이 보이게 한다
          const segCount: Record<number, number> = {};
          const ticks = lpns
            .map((lpn, i) => {
              if (t < entT(i)) return null;
              const seg = Math.floor(lpn / 1024);
              const k = segCount[seg] ?? 0;
              segCount[seg] = k + 1;
              return {seg, x: SEG_X(seg) + 6 + k * 3.7};
            })
            .filter(Boolean) as {seg: number; x: number}[];
          return (
            <g>
              {Array.from({length: 8}, (_, s) => {
                const dirty = dirtySegs.has(s);
                const n = segCount[s] ?? 0;
                return (
                  <g key={s}>
                    <Cell x={SEG_X(s)} y={SEG_Y} w={SEG_W} h={64}
                      stroke={dirty ? ACTIVE : '#475569'} rx={6}
                      fill={dirty ? 'rgba(251,191,36,0.08)' : 'none'} />
                    <Label x={SEG_X(s) + 8} y={SEG_Y + 26} size={22}
                      color={dirty ? ACTIVE : '#64748b'}>seg {s}</Label>
                    {n > 0 ? (
                      <Label x={SEG_X(s) + SEG_W - 8} y={SEG_Y + 26} size={22} anchor="end"
                        color={ACTIVE} weight={700}>✎{n}</Label>
                    ) : null}
                  </g>
                );
              })}
              {ticks.map((tk, i) => (
                <Cell key={i} x={tk.x} y={SEG_Y + 42} w={3} h={14} fill={ACTIVE} rx={1.5} />
              ))}
            </g>
          );
        })()}
        {/* 표의 갱신 행 → 소속 세그먼트 */}
        {latestE >= 0 ? (
          <line x1={TBL_X + COL_LPN_W + COL_PPN_W + 6} y1={ROW_Y(latestLpn - winStart) + 15}
            x2={SEG_X(Math.floor(latestLpn / 1024)) + SEG_W / 2} y2={SEG_Y + 66}
            stroke="#64748b" strokeWidth={1.5} strokeDasharray="3 3" />
        ) : null}
        {t >= DONE_T ? (
          <Label x={SEG_X(0)} y={700} size={22} color="#e2e8f0" weight={700}>
            dirty 세그먼트 {dirtySegs.size}개 — 맵 flush {dirtySegs.size * 4}KB
          </Label>
        ) : null}

        {/* 최종 비교 */}
        {frame >= SUMMARY_AT ? (
          <g>
            <rect x={740} y={724} width={976} height={116} rx={12} fill="#1e293b" />
            <Label x={1228} y={766} size={22} anchor="middle" color="#e2e8f0" weight={700}>
              물리 배치·program 비용 동일 — dirty 세그먼트 Seq {seqDirty}개({seqDirty * 4}KB) vs Ran {ranDirty}개({ranDirty * 4}KB)
            </Label>
            <Label x={1228} y={804} size={22} anchor="middle" color="#94a3b8">
              Random은 맵 flush(메타 쓰기)↑ · overwrite 시 invalid가 superblock 전역에 분산 → GC 비용↑
            </Label>
          </g>
        ) : null}

        {/* 마무리 카드 — 맵 저장 계층과 크기 (구 MapStructure 통합, FR-1.4) */}
        {frame >= HIERARCHY_AT ? (
          <g>
            <rect x={0} y={150} width={1920} height={810} fill="#0f172a" opacity={0.95} />
            <Label x={960} y={235} size={26} anchor="middle" color="#e2e8f0" weight={700}>
              맵 자체도 NAND에 저장된다 — 저장 계층과 크기
            </Label>
            {/* 세그먼트 행 */}
            {Array.from({length: 4}, (_, s) => (
              <g key={s}>
                <Cell x={400 + s * 205} y={290} w={190} h={72} stroke={ACTIVE} rx={8}
                  fill={s === 0 ? 'rgba(251,191,36,0.08)' : 'none'} />
                <Label x={495 + s * 205} y={320} size={22} anchor="middle" color={ACTIVE} weight={700}>seg {s}</Label>
                <Label x={495 + s * 205} y={350} size={22} anchor="middle" color="#94a3b8">4KB·1024행</Label>
              </g>
            ))}
            <Label x={1230} y={332} size={22} color="#64748b">… (dirty 세그먼트만 NAND에 flush)</Label>
            {/* 디렉토리 */}
            <line x1={495} y1={364} x2={880} y2={438} stroke="#e879f9" strokeWidth={2} strokeDasharray="5 5" />
            <line x1={1110} y1={364} x2={1000} y2={438} stroke="#e879f9" strokeWidth={2} strokeDasharray="5 5" />
            <Cell x={610} y={442} w={700} h={84} stroke="#e879f9" rx={10} />
            <Label x={960} y={476} size={22} anchor="middle" color="#f0abfc" weight={700}>
              디렉토리 (map of map) — 각 세그먼트의 NAND 위치(PBA 목록)
            </Label>
            <Label x={960} y={508} size={22} anchor="middle" color="#94a3b8">세그먼트를 flush할 때마다 여기의 PBA도 갱신된다</Label>
            {/* 루트 */}
            <line x1={960} y1={526} x2={960} y2={548} stroke={ACTIVE} strokeWidth={2} strokeDasharray="5 5" />
            <Cell x={720} y={552} w={480} h={60} stroke={ACTIVE} rx={10} />
            <Label x={960} y={589} size={22} anchor="middle" color={ACTIVE} weight={700}>
              루트 — 체크포인트에 포함 (부팅 복구의 출발점)
            </Label>
            {/* 크기 계산 */}
            <rect x={360} y={670} width={1200} height={120} rx={12} fill="#1e293b" />
            <Label x={960} y={716} size={22} anchor="middle" color="#e2e8f0" weight={700}>
              1TB ÷ 4KB = 256M 엔트리 × 4B = 맵 테이블 약 1GB (용량의 0.1%)
            </Label>
            <Label x={960} y={758} size={22} anchor="middle" color="#94a3b8">
              DRAM에 전부 못 올리는 구성 → 세그먼트 단위 demand loading + dirty flush (FR-1.4)
            </Label>
          </g>
        ) : null}

        <Caption index={pi} total={PHASES.length} text={PHASES[pi].caption} />
      </svg>
    </AbsoluteFill>
  );
};

export const mapWriteScenariosVideo: VideoDef = {
  id: 'MapWriteScenarios',
  durationInFrames: DURATION,
  component: MapWriteScenariosView,
  defaultProps: {},
};
