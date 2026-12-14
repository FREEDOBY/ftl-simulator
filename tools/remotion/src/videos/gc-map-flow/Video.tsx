import React from 'react';
import {AbsoluteFill, Sequence, interpolate, useCurrentFrame} from 'remotion';
import type {VideoDef} from '../../arch/types';
import {Title} from '../../arch/ArchVideo';
import {ACTIVE, Caption, Cell, FILLED, INVALID, Label, PageBadge} from '../../arch/dataviz';
import {GEO} from '../../arch/geometry';

/**
 * B3 — GC를 superblock 관점으로 (결정: GC·victim·erase 단위 = superblock).
 *  1 NAND 제약 + 앵커 (SB4 = 멤버 8블록, 구성표: D1P0만 B23 대체)
 *  2 overwrite → invalid가 SB4 전역에 흩어짐 (새 쓰기는 SB7에 superpage로)
 *  3 victim 선정 — superblock VPC 비교 (FR-3.2)
 *  4 valid 이동 — superpage 이동 Job 반복, 마지막 partial은 padding (결정 사항)
 *  5 L2P 표 CAS 갱신 + host 재기록 race (FR-3.3)
 *  6 멤버 8개 일괄 erase → 각자 P/E+1 → free pool, 구성표 해체 (FR-4.1)
 * 그리드 표기: 열 = 멤버 8개(die4×plane2) · 행 = superpage(pg offset) · 칸 = NAND page(16K) = 4K 슬롯 4개.
 */

const S1 = 150, S2 = 300, S3 = 90, S4 = 230, S5 = 170, S6 = 150;
const DURATION = S1 + S2 + S3 + S4 + S5 + S6;

const RED = '#f87171';
const GREEN = '#34d399';

// SB4 구성표 — D1P0만 bad 대체(B23)로 구성표의 존재 이유를 상기
const MEMBERS = [
  {dp: 'D0P0', blk: 4}, {dp: 'D0P1', blk: 4}, {dp: 'D1P0', blk: 23}, {dp: 'D1P1', blk: 4},
  {dp: 'D2P0', blk: 4}, {dp: 'D2P1', blk: 4}, {dp: 'D3P0', blk: 4}, {dp: 'D3P1', blk: 4},
];
const ROWS = 4; // superpage pg0~3만 표시 (이하 ⋮)

// 장면 2에서 천천히 보여줄 overwrite 3건 (위치 = pg·member·slot)
const OV3 = [
  {lpn: 812, pg: 0, m: 1, s: 2},
  {lpn: 2618, pg: 2, m: 5, s: 0},
  {lpn: 300, pg: 1, m: 3, s: 3},
];
// 장면 5 CAS 표 발췌 8건 — 여러 멤버에서 왔음을 보여줌. 5229는 race 케이스
const SAMPLE = [
  {lpn: 7, m: 0, pg: 0, s: 0}, {lpn: 1123, m: 1, pg: 1, s: 1}, {lpn: 2259, m: 2, pg: 0, s: 2},
  {lpn: 3471, m: 3, pg: 2, s: 0}, {lpn: 4877, m: 4, pg: 3, s: 1}, {lpn: 5229, m: 5, pg: 1, s: 3},
  {lpn: 6001, m: 6, pg: 2, s: 2}, {lpn: 7840, m: 7, pg: 0, s: 3},
];
const RACE_LPN = 5229;
const SAFE = new Set(SAMPLE.map((v) => `${v.pg},${v.m},${v.s}`)); // 끝까지 valid로 남길 위치

const invHash = (pg: number, m: number, s: number) => (pg * 131 + m * 37 + s * 17 + 5) % 100;
const SCATTER = 55; // 시간 경과 후 invalid 비율(%)

// 전체 128칸 중 최종 valid 수 (동적 계산 — 표시용)
const finalValid = (() => {
  let v = 0;
  for (let pg = 0; pg < ROWS; pg++) for (let m = 0; m < 8; m++) for (let s = 0; s < 4; s++) {
    const key = `${pg},${m},${s}`;
    const ov = OV3.some((o) => o.pg === pg && o.m === m && o.s === s);
    if (!ov && (SAFE.has(key) || invHash(pg, m, s) >= SCATTER)) v++;
  }
  return v;
})();

const SceneTitle: React.FC<{n: number; text: string}> = ({n, text}) => (
  <Label x={240} y={180} size={30} color="#e2e8f0" weight={700}>
    장면 {n}/6 — {text}
  </Label>
);

// ─── superblock 그리드: 열 = 멤버 8 · 행 = superpage(pg) · 칸 = NAND page(4K×4) ───
type SlotSt = 'v' | 'i' | 'e'; // valid / invalid / empty
const COL_X = (m: number) => 310 + m * 162;
const SBGrid: React.FC<{
  y: number; compact?: boolean; title: string;
  stateOf: (pg: number, m: number, s: number) => SlotSt;
  mark?: {pg: number; m: number; s: number; color: string} | null;
}> = ({y, compact, title, stateOf, mark}) => {
  const cellH = compact ? 34 : 44, rowGap = compact ? 42 : 52, slotH = cellH - 8;
  return (
    <g>
      <Label x={240} y={y - 62} size={22} color="#e2e8f0" weight={700}>{title}</Label>
      {MEMBERS.map((mb, m) => (
        <g key={m}>
          <Label x={COL_X(m) + 75} y={y - 32} size={22} anchor="middle" color="#94a3b8" weight={700}>{mb.dp}</Label>
          <Label x={COL_X(m) + 75} y={y - 6} size={22} anchor="middle"
            color={mb.blk !== 4 ? ACTIVE : '#64748b'} weight={700}>B{mb.blk}</Label>
        </g>
      ))}
      {Array.from({length: ROWS}, (_, pg) => (
        <g key={pg}>
          <Label x={300} y={y + pg * rowGap + cellH / 2 + 4} size={22} anchor="end" color="#64748b">pg{pg}</Label>
          {MEMBERS.map((_, m) => (
            <g key={m}>
              <Cell x={COL_X(m)} y={y + pg * rowGap} w={150} h={cellH} stroke="#334155" rx={4} />
              {Array.from({length: 4}, (_, s) => {
                const st = stateOf(pg, m, s);
                return (
                  <Cell key={s} x={COL_X(m) + 4 + s * 37} y={y + pg * rowGap + 4} w={33} h={slotH}
                    fill={st === 'v' ? FILLED : st === 'i' ? INVALID : 'none'}
                    stroke="none" rx={2} opacity={st === 'e' ? 0 : 1} />
                );
              })}
            </g>
          ))}
        </g>
      ))}
      <Label x={300 + 8 * 162 / 2} y={y + ROWS * rowGap + 16} size={22} anchor="middle" color="#475569">
        ⋮ pg4 ~ pg{GEO.BLOCK_PAGES - 1} (이하 생략) — 칸 = NAND page(16K) = 4K 슬롯 4개
      </Label>
      {mark ? (
        <rect x={COL_X(mark.m) + 2 + mark.s * 37} y={y + mark.pg * rowGap + 2} width={37} height={cellH - 4}
          rx={3} fill="none" stroke={mark.color} strokeWidth={2.5} />
      ) : null}
    </g>
  );
};

// ─── 장면 1: NAND 제약 + superblock 앵커 ───
const Scene1: React.FC = () => {
  const t = useCurrentFrame();
  const op = (at: number) => interpolate(t, [at, at + 10], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const DIE_W = 350, DIE_X = (d: number) => 230 + d * 370, PLANE_W = 160;
  const PLANE_X = (d: number, pl: number) => DIE_X(d) + 10 + pl * 170;
  return (
    <g>
      <SceneTitle n={1} text="왜 invalid가 생기고, 왜 superblock 단위인가" />
      <g opacity={op(10)}>
        <Label x={300} y={290} size={22} color={RED} weight={700}>① 덮어쓰기 불가 — program은 erase된 빈 칸에만 · ② erase는 블록 단위</Label>
      </g>
      <g opacity={op(38)}>
        <Label x={300} y={333} size={22} color={ACTIVE} weight={700}>∴ 수정 = 다른 곳에 새로 쓰기 (out-of-place) — 옛 칸은 invalid로 남는다</Label>
      </g>
      <g opacity={op(66)}>
        <Label x={300} y={376} size={22} color={GREEN} weight={700}>그리고 쓰기·erase는 8개 plane 묶음(superblock)으로 — GC 단위도 superblock</Label>
      </g>
      <g opacity={op(94)}>
        {Array.from({length: GEO.DIES}, (_, d) => (
          <g key={d}>
            <Cell x={DIE_X(d)} y={430} w={DIE_W} h={190} stroke="#475569" rx={10} />
            <Label x={DIE_X(d) + DIE_W / 2} y={452} size={22} color={GREEN} weight={700} anchor="middle">Die {d}</Label>
            {Array.from({length: GEO.PLANES}, (_, pl) => {
              const m = d * 2 + pl;
              return (
                <g key={pl}>
                  <Cell x={PLANE_X(d, pl)} y={462} w={PLANE_W} h={148} stroke="#64748b" rx={8} />
                  <Label x={PLANE_X(d, pl) + PLANE_W / 2} y={480} size={22} anchor="middle" color="#94a3b8">Plane {pl}</Label>
                  <Cell x={PLANE_X(d, pl) + 12} y={490} w={PLANE_W - 24} h={30} stroke={ACTIVE} rx={5}
                    fill="rgba(251,191,36,0.1)" />
                  <Label x={PLANE_X(d, pl) + PLANE_W / 2} y={510} size={22} anchor="middle" color={ACTIVE} weight={700}>
                    B{MEMBERS[m].blk}
                  </Label>
                  <Cell x={PLANE_X(d, pl) + 12} y={528} w={PLANE_W - 24} h={30} stroke="#60a5fa" rx={5} />
                  <Label x={PLANE_X(d, pl) + PLANE_W / 2} y={548} size={22} anchor="middle" color="#60a5fa" weight={700}>B7</Label>
                  <Label x={PLANE_X(d, pl) + PLANE_W / 2} y={592} size={22} anchor="middle" color="#475569">⋮</Label>
                </g>
              );
            })}
          </g>
        ))}
        <Label x={240} y={660} size={22} color={ACTIVE} weight={700}>
          ▲ 노랑 8개 묶음 = Superblock 4 (데이터 찬 상태. D1P0만 B23 — bad 대체, 구성표가 기억)
        </Label>
        <Label x={240} y={688} size={22} color="#60a5fa" weight={700}>
          ▲ 파랑 8개 묶음 = Superblock 7 — host 스트림 오픈 superblock (새 쓰기가 가는 곳)
        </Label>
      </g>
    </g>
  );
};

// ─── 장면 2: overwrite → invalid가 SB4 전역에 ───
const Scene2: React.FC = () => {
  const t = useCurrentFrame();
  const ovT = (j: number) => 40 + j * 60; // 3건 천천히
  const FAST = 230; // 시간 경과 몰아서
  const fastP = interpolate(t, [FAST, FAST + 45], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  let activeJ = -1;
  OV3.forEach((_, j) => { if (t >= ovT(j)) activeJ = j; });
  const stateOf = (pg: number, m: number, s: number): SlotSt => {
    const ovIdx = OV3.findIndex((o) => o.pg === pg && o.m === m && o.s === s);
    if (ovIdx >= 0) return t >= ovT(ovIdx) + 30 ? 'i' : 'v';
    if (SAFE.has(`${pg},${m},${s}`)) return 'v';
    const h = invHash(pg, m, s);
    return h < SCATTER * fastP ? 'i' : 'v';
  };
  let vpc = 0;
  for (let pg = 0; pg < ROWS; pg++) for (let m = 0; m < 8; m++) for (let s = 0; s < 4; s++) {
    if (stateOf(pg, m, s) === 'v') vpc++;
  }
  const cur = activeJ >= 0 ? OV3[activeJ] : null;
  return (
    <g>
      <SceneTitle n={2} text="overwrite — 새 데이터는 SB7의 superpage로, SB4엔 invalid만 남는다" />
      <SBGrid y={290} title={`victim이 될 Superblock 4 — VPC ${vpc} / 128 (표시 구간 pg0~3 기준)`}
        stateOf={stateOf}
        mark={cur && t < ovT(activeJ) + 34 ? {...cur, color: RED} : null} />
      {/* SB7 — host 스트림: superpage(한 행)로 적재 */}
      <Label x={240} y={568} size={22} color="#60a5fa" weight={700}>
        Superblock 7 (host 스트림) — 재기록은 여기에 superpage 단위로 쌓인다
      </Label>
      {MEMBERS.map((_, m) => (
        <g key={m}>
          <Cell x={COL_X(m)} y={580} w={150} h={40} stroke="#334155" rx={4} />
          {Array.from({length: 4}, (_, s) => {
            const slotIdx = m * 4 + s;
            const filled = activeJ >= 0 && slotIdx <= activeJ; // 천천히 3칸
            const fastFill = fastP > 0 && slotIdx < 32 * fastP; // 몰아서 채움
            return (
              <Cell key={s} x={COL_X(m) + 4 + s * 37} y={584} w={33} h={32}
                fill={filled || fastFill ? '#60a5fa' : 'none'} stroke="none" rx={2}
                opacity={filled || fastFill ? 0.9 : 0} />
            );
          })}
        </g>
      ))}
      <Label x={300 + 8 * 162 / 2} y={648} size={22} anchor="middle" color="#475569">pg0 (superpage 1장 = 4K × 32)</Label>
      {/* readout */}
      {cur && t < ovT(activeJ) + 56 ? (
        <Label x={960} y={700} size={22} anchor="middle" color={ACTIVE} weight={700}>
          HOST: LPN {cur.lpn} 재기록 → 새 위치 SB7에 program → l2p[{cur.lpn}] = SB7 주소 → SB4의 옛 칸({MEMBERS[cur.m].dp}·B{MEMBERS[cur.m].blk}·pg{cur.pg}·o{cur.s}) ✕
        </Label>
      ) : null}
      {t >= FAST ? (
        <Label x={960} y={700} size={22} anchor="middle" color="#94a3b8" weight={700}>
          …시간 경과: overwrite 누적 — invalid가 SB4의 멤버 전역에 흩어진다 (쓰기가 striping이었으므로) → VPC {vpc}/128
        </Label>
      ) : null}
    </g>
  );
};

// ─── 장면 3: victim 선정 (superblock VPC 비교) ───
const Scene3: React.FC = () => {
  const t = useCurrentFrame();
  const picked = t >= 35;
  const sbs = [
    {name: 'SB 4', vpc: finalValid}, {name: 'SB 5', vpc: 110}, {name: 'SB 6', vpc: 96}, {name: 'SB 8', vpc: 120},
  ];
  return (
    <g>
      <SceneTitle n={3} text="victim 선정 — superblock VPC 최저 (FR-3.1 / 3.2)" />
      <Label x={240} y={275} size={22} color="#94a3b8">
        free superblock 수위 저하 → GarbageCollector가 "옮길 valid가 가장 적은" superblock을 고른다 (비교 단위도 superblock)
      </Label>
      {sbs.map((b, i) => {
        const isV = i === 0 && picked;
        return (
          <g key={i}>
            <Cell x={240 + i * 380} y={330} w={330} h={190}
              stroke={isV ? ACTIVE : '#475569'} rx={12} fill={isV ? 'rgba(251,191,36,0.08)' : 'none'} />
            <Label x={405 + i * 380} y={385} size={23} anchor="middle" color={isV ? ACTIVE : '#cbd5e1'} weight={700}>{b.name}</Label>
            <Label x={405 + i * 380} y={428} size={22} anchor="middle" color={isV ? ACTIVE : '#94a3b8'}>VPC {b.vpc} / 128</Label>
            <Label x={405 + i * 380} y={466} size={22} anchor="middle" color="#64748b">이동할 valid {b.vpc}개</Label>
            {isV ? (
              <Label x={405 + i * 380} y={560} size={22} anchor="middle" color={ACTIVE} weight={700}>
                ▲ victim — 멤버 8개가 함께 처리된다
              </Label>
            ) : null}
          </g>
        );
      })}
      <Label x={240} y={640} size={22} color="#64748b">
        정책 플러그인: Greedy(VPC 최저) / Cost-Benefit(VPC+age) — 미결 · reclaim이면 블록 read count 발화 → owner_sb로 superblock 승격
      </Label>
    </g>
  );
};

// ─── 장면 4: valid 이동 — superpage Job 반복 + 마지막 partial padding ───
const Scene4: React.FC = () => {
  const t = useCurrentFrame();
  // valid 순서 목록 (pg→m→s 순회)
  const validList: {pg: number; m: number; s: number}[] = [];
  for (let pg = 0; pg < ROWS; pg++) for (let m = 0; m < 8; m++) for (let s = 0; s < 4; s++) {
    const key = `${pg},${m},${s}`;
    const ov = OV3.some((o) => o.pg === pg && o.m === m && o.s === s);
    if (!ov && (SAFE.has(key) || invHash(pg, m, s) >= SCATTER)) validList.push({pg, m, s});
  }
  const total = validList.length;
  const moveT = (k: number) => 30 + k * 2.4;
  const moved = validList.filter((_, k) => t >= moveT(k)).length;
  const jobNo = Math.min(Math.ceil(total / 32), Math.floor(moved / 32) + 1);
  const pad = 32 - (total % 32 === 0 ? 32 : total % 32);
  const stateOf = (pg: number, m: number, s: number): SlotSt => {
    const idx = validList.findIndex((v) => v.pg === pg && v.m === m && v.s === s);
    if (idx >= 0) return t >= moveT(idx) ? 'e' : 'v';
    return 'i';
  };
  return (
    <g>
      <SceneTitle n={4} text="valid 이동 — superpage 이동 Job 반복, GC 스트림 SB9로 (FR-2.3)" />
      <SBGrid y={282} compact title={`victim SB4 — 남은 valid ${total - moved} / ${total} (빠져나간 칸은 비움)`}
        stateOf={stateOf} mark={null} />
      {/* 목적지 SB9 — superpage 행이 차례로 채워짐 */}
      <Label x={240} y={548} size={22} color={GREEN} weight={700}>
        GC 스트림 Superblock 9 — superpage 이동 Job #{Math.min(jobNo, Math.ceil(total / 32))} 진행 중 (Job 1개 = superpage 1장)
      </Label>
      {Array.from({length: 2}, (_, row) => (
        <g key={row}>
          <Label x={300} y={562 + row * 48 + 24} size={22} anchor="end" color="#64748b">pg{row}</Label>
          {MEMBERS.map((_, m) => (
            <g key={m}>
              <Cell x={COL_X(m)} y={562 + row * 48} w={150} h={40} stroke="#334155" rx={4} />
              {Array.from({length: 4}, (_, s) => {
                const slotIdx = row * 32 + m * 4 + s;
                const isPad = slotIdx >= total && slotIdx < Math.ceil(total / 32) * 32;
                // 이동이 다 끝나면 마지막 partial superpage의 빈 슬롯을 padding으로 채운다 (결정 사항 시각화)
                const on = slotIdx < moved || (isPad && moved >= total);
                return (
                  <g key={s}>
                    <Cell x={COL_X(m) + 4 + s * 37} y={566 + row * 48} w={33} h={32}
                      fill={on ? (isPad ? '#475569' : FILLED) : 'none'} stroke="none" rx={2}
                      opacity={on ? 1 : 0} />
                    {on && isPad ? (
                      <Label x={COL_X(m) + 4 + s * 37 + 16} y={566 + row * 48 + 24} size={22}
                        anchor="middle" color="#94a3b8">P</Label>
                    ) : null}
                  </g>
                );
              })}
            </g>
          ))}
        </g>
      ))}
      <Label x={240} y={700} size={22} color={moved >= total ? ACTIVE : '#64748b'} weight={700}>
        {moved >= total
          ? `이동 완료 — 마지막 superpage의 빈 슬롯 ${pad}개는 padding으로 채워 program (결정 사항: partial stripe 불채택)`
          : 'DataRelocator가 멤버 전역에서 valid만 긁어 superpage로 재조립 — invalid는 읽지 않는다 (이동량 = VPC)'}
      </Label>
    </g>
  );
};

// ─── 장면 5: L2P 표 CAS 갱신 + race ───
const Scene5: React.FC = () => {
  const t = useCurrentFrame();
  const casT = (r: number) => 25 + r * 15;
  const HOST2 = 60; // 5229 host 재기록 (해당 CAS 전에)
  const sorted = [...SAMPLE].sort((a, b) => a.lpn - b.lpn);
  const oldPpn = (v: {m: number; pg: number; s: number}) =>
    `B${MEMBERS[v.m].blk}·${MEMBERS[v.m].dp}·pg${v.pg}·o${v.s}`;
  const newPpn = (k: number) => `B9·D${Math.floor(k / 2)}P${k % 2}·pg0·o${k % 4}`;
  return (
    <g>
      <SceneTitle n={5} text="L2P 표 CAS 갱신 — 값이 아직 SB4 멤버일 때만 교체 (FR-3.3)" />
      <Label x={240} y={272} size={22} color="#94a3b8">
        {`이동된 valid ${finalValid}개 전부가 갱신 대상 — 아래는 8건 발췌. 출처가 여러 멤버(B4들과 B23)라는 점에 주목`}
      </Label>
      <Cell x={530} y={296} w={150} h={34} stroke="#64748b" rx={4} fill="#1e293b" />
      <Cell x={680} y={296} w={460} h={34} stroke="#64748b" rx={4} fill="#1e293b" />
      <Label x={605} y={319} size={22} anchor="middle" color="#e2e8f0" weight={700}>LPN (index)</Label>
      <Label x={910} y={319} size={22} anchor="middle" color="#e2e8f0" weight={700}>PPN (값, 4B)</Label>
      {sorted.map((v, r) => {
        const k = SAMPLE.indexOf(v);
        const isRace = v.lpn === RACE_LPN;
        const hostDone = isRace && t >= HOST2;
        const casTried = t >= casT(r);
        const updated = casTried && !isRace;
        const y = 336 + r * 42;
        const stroke = isRace && casTried ? RED : casTried && t < casT(r) + 18 ? ACTIVE : '#475569';
        const val = hostDone ? 'B7·D1P0·pg1·o0 (host가 재기록)' : updated ? newPpn(k) : oldPpn(v);
        return (
          <g key={v.lpn}>
            <Cell x={530} y={y} w={150} h={38} stroke={stroke} rx={4} />
            <Cell x={680} y={y} w={460} h={38} stroke={stroke} rx={4}
              fill={updated ? 'rgba(96,165,250,0.12)' : hostDone ? 'rgba(248,113,113,0.1)' : 'none'} />
            <Label x={605} y={y + 25} size={22} anchor="middle" color="#cbd5e1">{v.lpn}</Label>
            <Label x={910} y={y + 25} size={22} anchor="middle"
              color={hostDone ? RED : updated ? '#93c5fd' : '#64748b'} weight={700}>{val}</Label>
            {updated && t < casT(r) + 22 ? (
              <Label x={1156} y={y + 25} size={22} color={ACTIVE}>← CAS 성공: SB4 → SB9</Label>
            ) : null}
            {isRace && casTried ? (
              <Label x={1156} y={y + 25} size={22} color={RED} weight={700}>✗ CAS 실패 (값≠SB4) → 이동본 폐기</Label>
            ) : null}
          </g>
        );
      })}
      <Label x={530} y={336 + 8 * 42 + 26} size={22} color="#64748b">
        CAS 조건: 현재 값이 아직 원본(SB4 멤버 주소)일 때만 — AddressTranslator 단일 직렬화 지점
      </Label>
    </g>
  );
};

// ─── 장면 6: 멤버 8개 일괄 erase → free, 구성표 해체 ───
const Scene6: React.FC = () => {
  const t = useCurrentFrame();
  const eraseT = (m: number) => 25 + m * 8;
  const allDone = t >= eraseT(7) + 15;
  return (
    <g>
      <SceneTitle n={6} text="멤버 8개 일괄 erase → free pool · 구성표[SB4] 해체 (FR-4.1)" />
      {MEMBERS.map((mb, m) => {
        const erased = t >= eraseT(m) + 10;
        return (
          <g key={m}>
            <Cell x={240 + m * 185} y={280} w={165} h={130}
              stroke={erased ? GREEN : t >= eraseT(m) ? ACTIVE : '#475569'} rx={10}
              fill={erased ? 'rgba(52,211,153,0.06)' : 'none'} />
            <Label x={322 + m * 185} y={316} size={22} anchor="middle" color="#cbd5e1" weight={700}>{mb.dp}</Label>
            <Label x={322 + m * 185} y={342} size={22} anchor="middle" color={mb.blk !== 4 ? ACTIVE : '#94a3b8'} weight={700}>
              B{mb.blk}
            </Label>
            <Label x={322 + m * 185} y={372} size={22} anchor="middle" color={erased ? GREEN : '#64748b'}>
              {erased ? 'FREE' : 'erasing…'}
            </Label>
            {erased ? (
              <Label x={322 + m * 185} y={398} size={22} anchor="middle" color={GREEN}>
                {mb.blk === 23 ? 'P/E 87→88' : 'P/E 100→101'}
              </Label>
            ) : null}
          </g>
        );
      })}
      <Label x={240} y={452} size={22} color="#94a3b8">
        P/E는 블록 개별 이력 — B23(대체 투입分)은 다른 값에서 +1. superblock 단위 P/E는 성립하지 않는다 (data_structures.md)
      </Label>
      {allDone ? (
        <g>
          <Label x={240} y={510} size={22} color={GREEN} weight={700}>
            멤버들은 각자 자기 plane의 free pool로 — "superblock 4"라는 묶음은 소멸 (구성표 엔트리 해체, owner_sb 무효화)
          </Label>
          <rect x={240} y={560} width={1480} height={150} rx={12} fill="#1e293b" />
          <Label x={980} y={610} size={22} anchor="middle" color="#e2e8f0" weight={700}>
            GC 한 사이클: overwrite로 invalid 분산 누적 → VPC 최저 superblock → superpage Job 반복 이동 → CAS → 일괄 erase
          </Label>
          <Label x={980} y={648} size={22} anchor="middle" color="#94a3b8">
            회수 단위 = 할당 단위(superblock) — 한 번의 회수로 바로 조립 가능한 free 세트가 나온다
          </Label>
          <Label x={980} y={682} size={22} anchor="middle" color="#64748b">
            비용 = valid 재기록(WAF) + CAS 메타 갱신 · race는 CAS가 방어 (FR-3.3)
          </Label>
        </g>
      ) : null}
    </g>
  );
};

// ─── 조립 ───
const CAPTIONS: {at: number; text: string}[] = [
  {at: 0, text: 'NAND 제약(덮어쓰기 불가·블록 erase) + 쓰기·erase 단위 = superblock — SB4(노랑)와 SB7(파랑)을 본다'},
  {at: S1, text: 'overwrite: 새 데이터는 SB7에 superpage로, SB4의 옛 칸은 ✕ — striping 쓰기였으므로 invalid도 멤버 전역에 흩어진다'},
  {at: S1 + 230, text: '시간 경과 — invalid 누적, VPC 128→' + finalValid + '. 이 찌꺼기를 superblock째 회수하는 것이 GC'},
  {at: S1 + S2, text: 'victim = VPC 최저 superblock (멤버 8블록 합산) — Greedy/Cost-Benefit (FR-3.2)'},
  {at: S1 + S2 + S3, text: 'DataRelocator가 멤버 전역의 valid를 superpage로 재조립해 SB9로 — 마지막 partial은 padding (결정 사항)'},
  {at: S1 + S2 + S3 + S4, text: 'l2p CAS 교체 — 이동 중 host가 쓴 5229는 CAS 실패 → 이동본 폐기 (FR-3.3)'},
  {at: S1 + S2 + S3 + S4 + S5, text: '멤버 8개 일괄 erase → 각자 P/E+1 → plane별 free pool, 구성표 해체 — 바로 조립 가능한 한 세트 회수'},
];

const GcMapFlowView: React.FC = () => {
  const frame = useCurrentFrame();
  let ci = 0;
  CAPTIONS.forEach((c, i) => { if (frame >= c.at) ci = i; });
  const b = [S1, S1 + S2, S1 + S2 + S3, S1 + S2 + S3 + S4, S1 + S2 + S3 + S4 + S5];
  const sceneIdx = frame < b[0] ? 1 : frame < b[1] ? 2 : frame < b[2] ? 3 : frame < b[3] ? 4 : frame < b[4] ? 5 : 6;
  return (
    <AbsoluteFill style={{backgroundColor: '#0f172a'}}>
      <svg width="100%" height="100%" viewBox="0 0 1920 1080">
        <Title frame={frame} title="GC — 데이터·맵 흐름 (superblock 단위)"
          subtitle="FR-3 · FR-4.1 — invalid 분산 누적 → superblock victim → superpage Job 이동 → CAS → 일괄 erase · 모듈/Job 관점은 GcFlow" />
        <PageBadge n={sceneIdx} total={6} />
        <Sequence from={0} durationInFrames={S1} layout="none"><Scene1 /></Sequence>
        <Sequence from={S1} durationInFrames={S2} layout="none"><Scene2 /></Sequence>
        <Sequence from={S1 + S2} durationInFrames={S3} layout="none"><Scene3 /></Sequence>
        <Sequence from={S1 + S2 + S3} durationInFrames={S4} layout="none"><Scene4 /></Sequence>
        <Sequence from={S1 + S2 + S3 + S4} durationInFrames={S5} layout="none"><Scene5 /></Sequence>
        <Sequence from={S1 + S2 + S3 + S4 + S5} durationInFrames={S6} layout="none"><Scene6 /></Sequence>
        <Caption index={ci} total={CAPTIONS.length} text={CAPTIONS[ci].text} />
      </svg>
    </AbsoluteFill>
  );
};

export const gcMapFlowVideo: VideoDef = {
  id: 'GcMapFlow',
  durationInFrames: DURATION,
  component: GcMapFlowView,
  defaultProps: {},
};
