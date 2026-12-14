import React from 'react';
import {AbsoluteFill, Sequence, useCurrentFrame} from 'remotion';
import type {VideoDef} from '../../arch/types';
import {Title} from '../../arch/ArchVideo';
import {ACTIVE, Caption, Cell, FILLED, Label, PageBadge} from '../../arch/dataviz';
import {GEO} from '../../arch/geometry';

/**
 * B4 — 블록 비우기·교체의 공통 기반: P2L 역방향 (data_structures.md §7).
 * 모든 장면은 die4×plane2 구조를 바탕에 깔고(GcMapFlow의 SB4와 동일 배역),
 * victim = D2P0·B4 를 확대해 들어간다.
 *  ① 문제: L2P는 LPN→PPN 한 방향 — "이 블록의 주인"을 역으로 찾으면 전수 스캔
 *  ② 답: program 시 page OOB에 P2L(주인 LPN ×4)+seq+CRC 동봉 — DRAM 비용 0
 *  ③ 절차: OOB 읽기 → 역검증(l2p[lpn]==이 PPN?) → valid만 이동 → CAS (FR-3.3)
 *  ④ 쓰이는 곳: GC/WL/reclaim/RTBB(bad 교체) 공통 — 예외는 SPO 전수 재계산뿐
 * SuperblockAssembly 장면 3에서 분리된 주제.
 */

// ─── 장면 길이 ───
const B1 = 150, B2 = 150, B3 = 220, B4 = 160;
const DURATION = B1 + B2 + B3 + B4;

const RED = '#f87171';
const GREEN = '#34d399';

// GcMapFlow의 SB4 구성과 동일 — D1P0만 B23(bad 대체), victim 포커스 = D2P0(B4)
const MEMBERS = [
  {dp: 'D0P0', blk: 4}, {dp: 'D0P1', blk: 4}, {dp: 'D1P0', blk: 23}, {dp: 'D1P1', blk: 4},
  {dp: 'D2P0', blk: 4}, {dp: 'D2P1', blk: 4}, {dp: 'D3P0', blk: 4}, {dp: 'D3P1', blk: 4},
];
const VICTIM = 4; // D2P0

// die4×plane2 공통 지오메트리 (전 데이터 영상 공유 좌표축)
const DIE_W = 350;
const DIE_X = (d: number) => 230 + d * 370;
const PLANE_W = 160;
const PLANE_X = (d: number, pl: number) => DIE_X(d) + 10 + pl * 170;
const CHIP_CX = (p: number) => PLANE_X(Math.floor(p / GEO.PLANES), p % GEO.PLANES) + PLANE_W / 2;

const SceneTitle: React.FC<{n: number; text: string}> = ({n, text}) => (
  <Label x={240} y={180} size={30} color="#e2e8f0" weight={700}>
    장면 {n}/4 — {text}
  </Label>
);

// ─── 공통: die4×plane2 밴드 — SB4 멤버 블록 + victim(D2P0·B4) 강조 ───
const DieBand: React.FC<{y: number; focus?: boolean}> = ({y, focus = true}) => {
  const PLANE_Y = y + 30;
  return (
    <g>
      {Array.from({length: GEO.DIES}, (_, d) => (
        <g key={d}>
          <Cell x={DIE_X(d)} y={y} w={DIE_W} h={118} stroke="#475569" rx={10} />
          <Label x={DIE_X(d) + DIE_W / 2} y={y + 22} size={22} color="#94a3b8" weight={700} anchor="middle">Die {d}</Label>
          {Array.from({length: GEO.PLANES}, (_, pl) => {
            const p = d * GEO.PLANES + pl;
            const isV = focus && p === VICTIM;
            return (
              <g key={pl}>
                <Cell x={PLANE_X(d, pl)} y={PLANE_Y} w={PLANE_W} h={78} stroke="#64748b" rx={8} />
                <Label x={CHIP_CX(p)} y={PLANE_Y + 22} size={22} anchor="middle" color="#94a3b8">
                  Plane {pl}
                </Label>
                <Cell x={PLANE_X(d, pl) + 12} y={PLANE_Y + 32} w={PLANE_W - 24} h={36}
                  stroke={isV ? '#fb923c' : '#475569'} rx={5}
                  fill={isV ? 'rgba(251,146,60,0.15)' : 'none'} />
                <Label x={CHIP_CX(p)} y={PLANE_Y + 57} size={22} anchor="middle"
                  color={isV ? '#fb923c' : MEMBERS[p].blk !== 4 ? ACTIVE : '#64748b'} weight={700}>
                  B{MEMBERS[p].blk}
                </Label>
              </g>
            );
          })}
        </g>
      ))}
      {focus ? (
        <Label x={CHIP_CX(VICTIM)} y={y + 148} size={22} anchor="middle" color="#fb923c" weight={700}>
          ▲ 비우려는 블록 — D2P0·B4
        </Label>
      ) : null}
    </g>
  );
};

// ─── 장면 1: 문제 — L2P는 한 방향 ───
const SceneProblem: React.FC = () => {
  const t = useCurrentFrame();
  return (
    <g>
      <SceneTitle n={1} text="문제 — 블록을 비우려면 칸마다 주인(LPN)을 알아야 한다" />
      <Label x={240} y={228} size={22} color="#94a3b8">
        Superblock 4의 멤버 8블록 (D1P0만 B23 — bad 대체) · GC/reclaim/bad 교체가 이 중 D2P0·B4를 비우려 한다
      </Label>
      <DieBand y={248} />
      {/* D2P0 확대 — pg×slot 격자 */}
      {t >= 50 ? (
        <>
          <line x1={CHIP_CX(VICTIM)} y1={408} x2={1072} y2={472}
            stroke="#fb923c" strokeWidth={2} strokeDasharray="6 4" />
          <Label x={1100} y={462} size={22} color="#fb923c" weight={700}>D2P0 · B4 확대 — pg0~3 (이하 생략)</Label>
          <Cell x={1060} y={476} w={620} h={240} stroke="#fb923c" rx={12} />
          {Array.from({length: 4}, (_, pg) => (
            <g key={pg}>
              <Label x={1118} y={496 + pg * 52 + 28} size={22} anchor="end" color="#64748b">pg{pg}</Label>
              {Array.from({length: 4}, (_, s) => (
                <Cell key={s} x={1134 + s * 130} y={496 + pg * 52} w={120} h={40}
                  fill={FILLED} stroke="none" rx={4} opacity={0.85} />
              ))}
            </g>
          ))}
          <Label x={1370} y={752} size={22} anchor="middle" color={ACTIVE} weight={700}>
            이 칸들의 주인 LPN은? — L2P로는 못 찾는다
          </Label>
        </>
      ) : null}
      {/* 좌: L2P 방향성 */}
      <g opacity={t >= 85 ? 1 : 0.2}>
        <Cell x={240} y={476} w={720} h={104} stroke="#475569" rx={12} />
        <Label x={270} y={518} size={22} color="#cbd5e1">l2p[LPN] = PPN</Label>
        <Label x={270} y={556} size={22} color={GREEN} weight={700}>정방향 LPN → PPN : 배열 인덱싱 한 번 O(1)</Label>
      </g>
      <g opacity={t >= 110 ? 1 : 0.2}>
        <Cell x={240} y={608} w={720} h={108} stroke={RED} rx={12} />
        <Label x={270} y={650} size={22} color={RED} weight={700}>역방향 PPN → LPN : 2.5억 엔트리 전수 스캔</Label>
        <Label x={270} y={688} size={22} color="#94a3b8">(1TB 기준) — 블록 하나 비울 때마다? 금지</Label>
      </g>
    </g>
  );
};

// ─── 장면 2: 답 — OOB의 P2L ───
const SLOT_LPNS = [812, 2618, 300, 7];
const SceneOob: React.FC = () => {
  const t = useCurrentFrame();
  return (
    <g>
      <SceneTitle n={2} text="답 — 역방향(P2L)은 NAND page OOB에, DRAM 비용 0" />
      <Label x={240} y={228} size={22} color="#94a3b8">
        D2P0·B4의 pg0 하나를 꺼내 보면 — program하는 순간, 같은 page의 spare(OOB)에 주인 명단이 동봉돼 있다 (data_structures.md §7)
      </Label>
      <DieBand y={248} />
      {/* D2P0·B4·pg0 → NAND page 확대 */}
      {t >= 40 ? (
        <>
          <line x1={CHIP_CX(VICTIM)} y1={408} x2={700} y2={500}
            stroke="#fb923c" strokeWidth={2} strokeDasharray="6 4" />
          <Label x={240} y={492} size={22} color="#93c5fd" weight={700}>
            D2P0 · B4 · pg0 — NAND page = data 16KB + spare(OOB)
          </Label>
          {SLOT_LPNS.map((lpn, s) => (
            <g key={s}>
              <Cell x={240 + s * 270} y={508} w={260} h={110}
                fill={t >= 55 + s * 10 ? FILLED : 'none'} stroke="#64748b" rx={8}
                opacity={t >= 55 + s * 10 ? 0.9 : 0.4} />
              <Label x={370 + s * 270} y={556} size={22} anchor="middle" color="#0f172a" weight={700}>
                {t >= 55 + s * 10 ? `4K 슬롯 ${s}` : ''}
              </Label>
              <Label x={370 + s * 270} y={590} size={22} anchor="middle" color="#1e293b">
                {t >= 55 + s * 10 ? `(LPN ${lpn}의 데이터)` : ''}
              </Label>
            </g>
          ))}
          <g opacity={t >= 100 ? 1 : 0.15}>
            <Cell x={1330} y={508} w={350} h={110} stroke={ACTIVE} rx={8} fill="rgba(251,191,36,0.08)" />
            <Label x={1505} y={544} size={22} anchor="middle" color={ACTIVE} weight={700}>OOB (spare)</Label>
            <Label x={1505} y={578} size={22} anchor="middle" color="#e2e8f0">P2L: 812·2618·300·7</Label>
            <Label x={1505} y={606} size={22} anchor="middle" color="#94a3b8">+ seq + CRC</Label>
          </g>
        </>
      ) : null}
      <g opacity={t >= 120 ? 1 : 0}>
        <Label x={240} y={690} size={22} color={ACTIVE} weight={700}>
          별도의 역방향 테이블을 DRAM에 만들지 않는다 — 데이터가 자기 주인을 기억한다
        </Label>
        <Label x={240} y={726} size={22} color="#94a3b8">
          seq(기록 순번)는 SPO replay 순서 복원용 (FR-6.2) · CRC는 OOB 자체 손상 검출용
        </Label>
      </g>
    </g>
  );
};

// ─── 장면 3: 절차 — OOB → 역검증 → 이동 → CAS ───
const ROWS3 = [
  {lpn: 812, here: 'D2P0·B4·pg0·o0', cur: 'D2P0·B4·pg0·o0', valid: true},
  {lpn: 2618, here: 'D2P0·B4·pg0·o1', cur: 'D1P0·B7·pg3·o1', valid: false},
  {lpn: 300, here: 'D2P0·B4·pg0·o2', cur: 'D2P0·B4·pg0·o2', valid: true},
  {lpn: 7, here: 'D2P0·B4·pg0·o3', cur: 'D2P0·B4·pg0·o3', valid: true},
];
const SceneVerify: React.FC = () => {
  const t = useCurrentFrame();
  const stepT = (i: number) => 30 + i * 35;
  return (
    <g>
      <SceneTitle n={3} text="블록 비우기 — OOB 읽기 → 역검증 → valid만 이동 → CAS (FR-3.3)" />
      <DieBand y={210} />
      {/* 판정 테이블 — D2P0·B4·pg0의 OOB 4건 */}
      <Label x={270} y={420} size={22} color="#93c5fd" weight={700}>OOB가 말한 주인</Label>
      <Label x={800} y={420} size={22} color="#93c5fd" weight={700}>역검증: l2p[LPN] == 이 위치?</Label>
      <Label x={1414} y={420} size={22} color="#93c5fd" weight={700}>판정 → 조치</Label>
      {ROWS3.map((r, i) => {
        const on = t >= stepT(i);
        const judged = t >= stepT(i) + 18;
        return (
          <g key={r.lpn} opacity={on ? 1 : 0.15}>
            <Cell x={240} y={436 + i * 82} w={1440} h={70}
              stroke={judged ? (r.valid ? GREEN : RED) : on ? ACTIVE : '#334155'} rx={10} />
            <Label x={270} y={480 + i * 82} size={22} color="#e2e8f0" weight={700}>
              LPN {r.lpn} @ {r.here}
            </Label>
            <Label x={800} y={480 + i * 82} size={22} color={judged ? (r.valid ? GREEN : RED) : '#94a3b8'}>
              l2p[{r.lpn}] = {r.cur} {judged ? (r.valid ? '→ 일치' : '→ 불일치 (host 재기록)') : '…'}
            </Label>
            {judged ? (
              <Label x={1414} y={480 + i * 82} size={22} color={r.valid ? GREEN : RED} weight={700}>
                {r.valid ? 'valid → SB9 이동 → CAS' : 'invalid → 버림'}
              </Label>
            ) : null}
          </g>
        );
      })}
      <g opacity={t >= stepT(3) + 30 ? 1 : 0}>
        <rect x={240} y={786} width={1440} height={100} rx={12} fill="#1e293b" />
        <Label x={960} y={826} size={22} anchor="middle" color="#e2e8f0" weight={700}>
          역검증과 CAS는 같은 비교다 — 이동 중 host가 덮어쓰면 자동으로 걸러진다 (race 방어, FR-3.3)
        </Label>
        <Label x={960} y={862} size={22} anchor="middle" color="#94a3b8">
          invalid는 읽지도 않는다 → 이동량 = VPC · OOB 스캔 비용이 아까우면 validity bitmap(32MB) — 미결
        </Label>
      </g>
    </g>
  );
};

// ─── 장면 4: 쓰이는 곳 — 그리고 예외 ───
const USERS = [
  {name: 'GC victim', sub: 'superblock 비우기', ref: '→ GcMapFlow'},
  {name: 'WL static 이동', sub: 'cold 블록 교체', ref: 'FR-4.3'},
  {name: 'read reclaim', sub: '열화 블록 탈출', ref: 'FR-8.1/8.2'},
  {name: 'RTBB·bad 교체', sub: '죽은 블록 valid 구출', ref: 'FR-5.2'},
];
const SceneUsers: React.FC = () => {
  const t = useCurrentFrame();
  return (
    <g>
      <SceneTitle n={4} text="같은 절차가 쓰이는 곳 — 트리거만 다른 블록 이동" />
      {USERS.map((u, i) => (
        <g key={u.name} opacity={t >= 15 + i * 15 ? 1 : 0.15}>
          <Cell x={240 + i * 370} y={280} w={340} h={170} stroke="#fb923c" rx={12} />
          <Label x={410 + i * 370} y={330} size={22} anchor="middle" color="#e2e8f0" weight={700}>{u.name}</Label>
          <Label x={410 + i * 370} y={372} size={22} anchor="middle" color="#94a3b8">{u.sub}</Label>
          <Label x={410 + i * 370} y={414} size={22} anchor="middle" color="#64748b">{u.ref}</Label>
        </g>
      ))}
      <Label x={240} y={520} size={22} color={t >= 80 ? ACTIVE : '#334155'} weight={700}>
        전부 DataRelocator 하나가 실행한다 — "이동 엔진 단일화" (module_architecture.md 결정 1)
      </Label>
      <g opacity={t >= 105 ? 1 : 0}>
        <rect x={240} y={580} width={1440} height={110} rx={12} fill="#1e293b" />
        <Label x={960} y={624} size={22} anchor="middle" color="#e2e8f0" weight={700}>
          L2P를 전수로 훑는 유일한 순간 = SPO 부팅 복구 — 어차피 L2P 재구성 + VPC/free 전부 재계산
        </Label>
        <Label x={960} y={660} size={22} anchor="middle" color="#94a3b8">
          평시 역방향은 언제나 OOB P2L — DRAM 0원으로 산 역인덱스
        </Label>
      </g>
    </g>
  );
};

// ─── 조립 ───
const CAPTIONS: {at: number; text: string}[] = [
  {at: 0, text: 'L2P는 LPN→PPN 한 방향 — D2P0·B4를 비우려면 역방향(주인 찾기)이 필요하다'},
  {at: B1, text: 'program 시 page OOB에 P2L(주인 LPN ×4)+seq+CRC 동봉 — 데이터가 자기 주인을 기억 (data_structures.md §7)'},
  {at: B1 + B2, text: 'OOB 읽기 → 역검증(l2p[lpn]==이 위치?) → valid만 이동 → CAS — 역검증과 CAS는 같은 검사 (FR-3.3)'},
  {at: B1 + B2 + B3, text: 'GC·WL·reclaim·bad 교체 공통 절차 — 실행은 DataRelocator 단일, 예외는 SPO 전수 재계산뿐'},
];

const BlockReplaceView: React.FC = () => {
  const frame = useCurrentFrame();
  let ci = 0;
  CAPTIONS.forEach((c, i) => { if (frame >= c.at) ci = i; });
  const sceneIdx = frame < B1 ? 1 : frame < B1 + B2 ? 2 : frame < B1 + B2 + B3 ? 3 : 4;
  return (
    <AbsoluteFill style={{backgroundColor: '#0f172a'}}>
      <svg width="100%" height="100%" viewBox="0 0 1920 1080">
        <Title frame={frame} title="Block 비우기·교체 — P2L 역방향 (OOB)"
          subtitle="data_structures.md §7 · FR-3.3 — L2P 역스캔 없이 주인을 찾는 법 · SuperblockAssembly에서 이어짐" />
        <PageBadge n={sceneIdx} total={4} />
        <Sequence from={0} durationInFrames={B1} layout="none"><SceneProblem /></Sequence>
        <Sequence from={B1} durationInFrames={B2} layout="none"><SceneOob /></Sequence>
        <Sequence from={B1 + B2} durationInFrames={B3} layout="none"><SceneVerify /></Sequence>
        <Sequence from={B1 + B2 + B3} durationInFrames={B4} layout="none"><SceneUsers /></Sequence>
        <Caption index={ci} total={CAPTIONS.length} text={CAPTIONS[ci].text} />
      </svg>
    </AbsoluteFill>
  );
};

export const blockReplaceVideo: VideoDef = {
  id: 'BlockReplace',
  durationInFrames: DURATION,
  component: BlockReplaceView,
  defaultProps: {},
};
