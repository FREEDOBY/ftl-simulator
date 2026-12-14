import React from 'react';
import {AbsoluteFill, Sequence, interpolate, useCurrentFrame} from 'remotion';
import type {VideoDef} from '../../arch/types';
import {Title} from '../../arch/ArchVideo';
import {ACTIVE, Caption, Cell, Label, PageBadge} from '../../arch/dataviz';

/**
 * D1 — media fail 시나리오별 처리. 섹션(A~D) = 페이지.
 *  1 개요 지도  2 [A] 쓰기 실패  3 [B] 읽기 실패 스펙트럼
 *  4 [C] 열화 원인→예방 매핑  5 [D] 시스템 수준  6 원칙 요약
 * 기준: ack 전 실패는 안전(재기록 가능) / ack 후 실패가 진짜 위협 / silent corruption 불허.
 */

const P1 = 130, P2 = 170, P3 = 210, P4 = 170, P5 = 170, P6 = 130;
const DURATION = P1 + P2 + P3 + P4 + P5 + P6;

const RED = '#f87171';
const GREEN = '#34d399';

const SceneTitle: React.FC<{n: number; text: string}> = ({n, text}) => (
  <Label x={240} y={180} size={30} color="#e2e8f0" weight={700}>
    장면 {n}/6 — {text}
  </Label>
);

// ─── 1. 개요 지도 ───
const SceneMap: React.FC = () => {
  const t = useCurrentFrame();
  const secs = [
    {k: 'A', name: '쓰기 실패', sub: 'program / erase fail', note: 'ack 전 → 데이터 안전', color: GREEN, at: 20},
    {k: 'B', name: '읽기 실패', sub: 'RBER 상승 ~ UECC', note: 'ack 후 → 유일한 유실 경로', color: RED, at: 40},
    {k: 'C', name: '열화 원인', sub: 'wear · retention · disturb · SPO', note: 'B를 일으키는 메커니즘 → 예방', color: ACTIVE, at: 60},
    {k: 'D', name: '시스템 수준', sub: '메타 · spare · EOL', note: '블록 하나를 넘는 실패', color: '#e879f9', at: 80},
  ];
  return (
    <g>
      <SceneTitle n={1} text="media fail 지도 — ack 전/후가 운명을 가른다" />
      {secs.map((s, i) => (
        <g key={s.k} opacity={t >= s.at ? 1 : 0.15}>
          <Cell x={240 + (i % 2) * 740} y={250 + Math.floor(i / 2) * 210} w={700} h={180}
            stroke={s.color} rx={14} fill={`${s.color === ACTIVE ? 'rgba(251,191,36,0.05)' : 'none'}`} />
          <Label x={280 + (i % 2) * 740} y={300 + Math.floor(i / 2) * 210} size={26} color={s.color} weight={700}>
            {s.k}. {s.name}
          </Label>
          <Label x={280 + (i % 2) * 740} y={340 + Math.floor(i / 2) * 210} size={22} color="#cbd5e1">{s.sub}</Label>
          <Label x={280 + (i % 2) * 740} y={386 + Math.floor(i / 2) * 210} size={22} color="#94a3b8">→ {s.note}</Label>
        </g>
      ))}
      <g opacity={t >= 100 ? 1 : 0}>
        <rect x={240} y={700} width={1400} height={88} rx={12} fill="#1e293b" />
        <Label x={940} y={736} size={22} anchor="middle" color="#e2e8f0" weight={700}>
          원칙: 쓰기 실패는 재기록으로 공짜 복구 · 읽기 실패는 예방이 본질 · 틀린 데이터는 절대 반환하지 않는다
        </Label>
        <Label x={940} y={768} size={22} anchor="middle" color="#94a3b8">
          이 지도의 전 항목이 NandMock ErrorInject/PowerCut의 주입 요구 시나리오다
        </Label>
      </g>
    </g>
  );
};

// ─── 2. [A] 쓰기 실패 ───
const SceneWrite: React.FC = () => {
  const t = useCurrentFrame();
  const steps = ['① 데이터 재기록 — 버퍼/원본이 아직 있다 (ack·CAS 전)', '② 기존 valid rebuild 이동 — DataRelocator가 수행', '③ grown BB 등록·격리 — free pool 영구 제외 (FR-5.3)'];
  return (
    <g>
      <SceneTitle n={2} text="[A] 쓰기 실패 — ack 전이라 데이터는 안전하다 (FR-5.2)" />
      {/* A1 program fail — 메인 흐름 */}
      <Cell x={240} y={240} w={1440} h={240} stroke={RED} rx={12} />
      <Label x={270} y={278} size={22} color={RED} weight={700}>A1. program fail — 쓰는 순간 블록이 죽음 (RTBB)</Label>
      {steps.map((s, i) => (
        <g key={i} opacity={t >= 35 + i * 30 ? 1 : 0.15}>
          <Cell x={290 + i * 460} y={310} w={430} h={110}
            stroke={t >= 35 + i * 30 ? ACTIVE : '#334155'} rx={10} />
          <Label x={310 + i * 460} y={348} size={22} color="#e2e8f0" weight={700}>{s.split(' — ')[0]}</Label>
          <Label x={310 + i * 460} y={378} size={22} color="#94a3b8">{s.split(' — ')[1]}</Label>
          {i < 2 ? (
            <Label x={290 + i * 460 + 444} y={372} size={22} color={t >= 65 + i * 30 ? ACTIVE : '#334155'}>→</Label>
          ) : null}
        </g>
      ))}
      <Label x={290} y={452} size={22} color={t >= 125 ? '#94a3b8' : '#334155'}>
        host는 모른다 — ack는 재기록 성공 후에 나간다 · GC 이동 중이었다면 원본이 아직 valid (CAS 전)
      </Label>
      {/* A2 / A3 */}
      <g opacity={t >= 125 ? 1 : 0.15}>
        <Cell x={240} y={520} w={700} h={150} stroke="#64748b" rx={12} />
        <Label x={270} y={558} size={22} color="#e2e8f0" weight={700}>A2. erase fail</Label>
        <Label x={270} y={592} size={22} color="#94a3b8">반납 중 실패 — 블록은 전부 invalid라 구출할 것 없음</Label>
        <Label x={270} y={620} size={22} color="#94a3b8">→ 등록·격리만 하면 끝 (가장 싼 실패)</Label>
      </g>
      <g opacity={t >= 145 ? 1 : 0.15}>
        <Cell x={980} y={520} w={700} h={150} stroke="#64748b" rx={12} />
        <Label x={1010} y={558} size={22} color="#e2e8f0" weight={700}>A3. program pass였지만 품질 불량 (early failure)</Label>
        <Label x={1010} y={592} size={22} color="#94a3b8">status로는 못 잡는다 — 이후 읽기/patrol에서 정정 비트 과다로 발견</Label>
        <Label x={1010} y={620} size={22} color="#94a3b8">→ B 경로(reclaim)로 합류 (FR-8.2)</Label>
      </g>
    </g>
  );
};

// ─── 3. [B] 읽기 실패 스펙트럼 ───
const SceneRead: React.FC = () => {
  const t = useCurrentFrame();
  const lvl = interpolate(t, [20, 150], [0.1, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const stage = lvl < 0.35 ? 0 : lvl < 0.62 ? 1 : lvl < 0.9 ? 2 : 3; // B1~B4
  const cards: {name: string; act: string; act2?: string; color: string}[] = [
    {name: 'B1. correctable · 임계 이하', act: '정상 — 아무것도 안 함', color: GREEN},
    {name: 'B2. correctable · 임계 초과', act: '예방 reclaim — UECC 전에 이동 (FR-8.1/8.2)', act2: '블록은 erase 후 정상 재사용 (BB 등록·spare 차감 아님 — 상태 열화일 뿐)', color: ACTIVE},
    {name: 'B3. UECC → 에스컬레이션', act: 'retry → soft decoding → RAID(구성 시) — 성공 시 반환 + 즉시 reclaim, 반복 블록은 BB 승격', color: '#fb923c'},
    {name: 'B4. UECC → 복구 실패', act: '데이터 유실 확정 — host에 media error 정직 반환 · SMART 집계 (silent corruption 불허)', color: RED},
  ];
  return (
    <g>
      <SceneTitle n={3} text="[B] 읽기 실패 — ack된 데이터의 위기, 에러율 스펙트럼 대응 (FR-8)" />
      {/* 에러율 게이지 */}
      <Label x={240} y={255} size={22} color="#94a3b8" weight={700}>RBER (정정 비트 수) ↑</Label>
      <Cell x={240} y={270} w={90} h={500} stroke="#475569" rx={8} />
      <rect x={244} y={270 + 496 - 492 * lvl} width={82} height={492 * lvl} rx={6}
        fill={stage >= 3 ? RED : stage >= 2 ? '#fb923c' : stage >= 1 ? ACTIVE : GREEN} opacity={0.8} />
      <Label x={285} y={300} size={22} anchor="middle" color={RED}>UECC</Label>
      <line x1={240} y1={372} x2={330} y2={372} stroke={RED} strokeWidth={2} strokeDasharray="4 4" />
      <line x1={240} y1={500} x2={330} y2={500} stroke={ACTIVE} strokeWidth={2} strokeDasharray="4 4" />
      <Label x={345} y={505} size={22} color={ACTIVE}>reclaim 임계</Label>
      <Label x={345} y={377} size={22} color={RED}>정정 한계</Label>
      {/* 대응 카드 */}
      {cards.map((c, i) => {
        const on = stage >= i;
        const active = stage === i;
        return (
          <g key={i} opacity={on ? 1 : 0.2}>
            <Cell x={495} y={262 + i * 128} w={1185} h={112}
              stroke={active ? c.color : on ? '#64748b' : '#334155'} rx={12}
              fill={active ? 'rgba(251,191,36,0.05)' : 'none'} />
            <Label x={527} y={c.act2 ? 296 + i * 128 : 300 + i * 128} size={22} color={c.color} weight={700}>{c.name}</Label>
            <Label x={527} y={c.act2 ? 326 + i * 128 : 332 + i * 128} size={22} color="#cbd5e1">{c.act}</Label>
            {c.act2 ? (
              <Label x={527} y={356 + i * 128} size={22} color="#94a3b8">{c.act2}</Label>
            ) : null}
            {i === 2 && active ? (
              <g>
                {['retry', 'soft', 'RAID'].map((s, si) => (
                  <g key={s}>
                    <Cell x={1250 + si * 140} y={280 + i * 128} w={120} h={40}
                      stroke={t >= 110 + si * 15 ? ACTIVE : '#475569'} rx={6} />
                    <Label x={1310 + si * 140} y={306 + i * 128} size={22} anchor="middle"
                      color={t >= 110 + si * 15 ? ACTIVE : '#64748b'} weight={700}>{s}</Label>
                  </g>
                ))}
              </g>
            ) : null}
          </g>
        );
      })}
      <Label x={495} y={800} size={22} color={stage >= 3 ? '#e2e8f0' : '#334155'} weight={700}>
        핵심: B2(예방)가 일을 잘하면 B3·B4는 드물어야 한다 — patrol·read count가 상시 가동되는 이유
      </Label>
    </g>
  );
};

// ─── 4. [C] 열화 원인 → 예방 매핑 ───
const SceneCause: React.FC = () => {
  const t = useCurrentFrame();
  const rows = [
    {cause: 'C1. P/E wear-out — 수명 소진 (영구)', fix: 'Wear Leveling — dynamic(할당) + static(이동)', mod: 'WearLeveler · BlockAllocator / FR-4'},
    {cause: 'C2. retention loss — 시간 경과, cold data 위험', fix: 'patrol read 주기 순회로 조기 발견', mod: 'ReadReclaimer / FR-8.2'},
    {cause: 'C3. read disturb — 읽기 누적, hot-read 주변 위험', fix: 'read count 임계 도달 시 reclaim', mod: 'ReadReclaimer · BlockAllocator / FR-8.1'},
    {cause: 'C4. program disturb — 이웃 program의 간섭', fix: '블록 내 순차 program 규칙 + patrol', mod: 'PageAllocator · NandMock assert'},
    {cause: 'C5. 오픈 블록 장기 방치 — partial 상태 retention 취약', fix: '타임아웃 시 padding으로 close (A안과 동일 사상)', mod: 'PageAllocator'},
    {cause: 'C6. SPO 중 program 중단 — 쓰다 만 page·lower-page 오염', fix: '부팅 복구 때 무효화·재배치', mod: 'MetaRecovery / FR-6.4'},
  ];
  return (
    <g>
      <SceneTitle n={4} text="[C] 열화 원인별 예방 — UECC가 되기 전에 움직인다" />
      {rows.map((r, i) => {
        const on = t >= 20 + i * 22;
        return (
          <g key={i} opacity={on ? 1 : 0.15}>
            <Cell x={240} y={240 + i * 92} w={660} h={78} stroke={on ? RED : '#334155'} rx={10} />
            <Label x={268} y={272 + i * 92} size={22} color="#e2e8f0" weight={700}>{r.cause.split(' — ')[0]}</Label>
            <Label x={268} y={298 + i * 92} size={22} color="#94a3b8">{r.cause.split(' — ')[1]}</Label>
            <Label x={940} y={284 + i * 92} size={22} color={on ? ACTIVE : '#334155'}>→</Label>
            <Cell x={990} y={240 + i * 92} w={690} h={78} stroke={on ? GREEN : '#334155'} rx={10} />
            <Label x={1018} y={272 + i * 92} size={22} color="#e2e8f0" weight={700}>{r.fix}</Label>
            <Label x={1018} y={298 + i * 92} size={22} color="#64748b">{r.mod}</Label>
          </g>
        );
      })}
    </g>
  );
};

// ─── 5. [D] 시스템 수준 ───
const SceneSystem: React.FC = () => {
  const t = useCurrentFrame();
  const spare = interpolate(t, [80, 130], [0.6, 0.04], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const eol = t >= 135;
  return (
    <g>
      <SceneTitle n={5} text="[D] 시스템 수준 — 블록 하나를 넘는 실패" />
      {/* D1 메타 보호 */}
      <g opacity={t >= 20 ? 1 : 0.15}>
        <Cell x={240} y={240} w={700} h={210} stroke="#e879f9" rx={12} />
        <Label x={270} y={278} size={22} color="#e879f9" weight={700}>D1. 메타 영역 자체의 UECC (FR-8.4)</Label>
        <Label x={270} y={310} size={22} color="#94a3b8">세그먼트 1개 유실 = 논리 4MB 소실 — 데이터보다 치명적</Label>
        {['사본 A', '사본 B'].map((n, i) => (
          <g key={i}>
            <Cell x={290 + i * 200} y={335} w={180} h={64} stroke="#e879f9" rx={8}
              fill={t >= 45 ? 'rgba(232,121,249,0.1)' : 'none'} />
            <Label x={380 + i * 200} y={362 + 8} size={22} anchor="middle" color="#f0abfc" weight={700}>{n} + CRC</Label>
          </g>
        ))}
        <Label x={700} y={374} size={22} color="#94a3b8">→ 한쪽이 죽어도 복구</Label>
        <Label x={270} y={432} size={22} color="#64748b">CRC로 silent 손상 검출 — "정확하거나, 틀렸음을 알거나"</Label>
      </g>
      {/* D3 initial BB */}
      <g opacity={t >= 50 ? 1 : 0.15}>
        <Cell x={980} y={240} w={700} h={210} stroke="#64748b" rx={12} />
        <Label x={1010} y={278} size={22} color="#e2e8f0" weight={700}>D3. initial bad block — 공장 출하 불량 (FR-5.1)</Label>
        <Label x={1010} y={310} size={22} color="#94a3b8">첫 부팅 때 공장 마킹 전수 스캔 → bad table 등록 → 원천 배제</Label>
        <Label x={1010} y={338} size={22} color="#94a3b8">한 번 영속화하면 끝 — runtime의 grown BB와 같은 명단에서 관리</Label>
        <Label x={1010} y={400} size={22} color="#64748b">D2. RAID 패리티 동반 손상(이중 실패) → B4 귀결</Label>
      </g>
      {/* D4 spare 고갈 → EOL */}
      <g opacity={t >= 75 ? 1 : 0.15}>
        <Cell x={240} y={500} w={1440} h={230} stroke={eol ? RED : '#64748b'} rx={12} />
        <Label x={270} y={538} size={22} color={eol ? RED : '#e2e8f0'} weight={700}>
          D4. grown BB 누적 → spare 고갈 → EOL (FR-7.4)
        </Label>
        <Label x={270} y={580} size={22} color="#94a3b8">spare 블록 잔량</Label>
        <Cell x={270} y={594} w={1000} h={34} stroke="#475569" rx={6} />
        <rect x={272} y={596} width={996 * spare} height={30} rx={5} fill={spare < 0.1 ? RED : GREEN} />
        <Label x={1290} y={618} size={22} color={spare < 0.1 ? RED : '#64748b'}>{spare < 0.1 ? '고갈 임박!' : ''}</Label>
        <Label x={270} y={672} size={22} color={eol ? RED : '#334155'} weight={700}>
          {eol ? '→ HealthMonitor가 EOL 판정 → read-only 전환: 더는 쓰지 않되, 읽기는 끝까지 보장 (데이터의 존엄사)' : 'HealthMonitor가 잔량을 상시 집계 (SMART)'}
        </Label>
      </g>
    </g>
  );
};

// ─── 6. 원칙 요약 ───
const ScenePrinciples: React.FC = () => {
  const t = useCurrentFrame();
  const lines = [
    ['① ack 전 실패는 공짜다', '버퍼·원본이 있는 동안의 실패는 재기록으로 끝 — ack·CAS를 성공 뒤로 미룬 설계의 보상'],
    ['② ack 후는 예방이 본질', 'patrol·read count·WL이 상시 가동 — UECC는 예방이 실패한 사건이어야 한다'],
    ['③ 복구는 에스컬레이션', '싼 수단부터: retry → soft decoding → RAID — 성공해도 그 자리에 두지 않는다(reclaim)'],
    ['④ 실패는 정직하게', '복구 불가면 media error 반환 — silent corruption은 유실보다 나쁘다'],
    ['⑤ 메타는 특별 취급', '이중화 + CRC (FR-8.4) — 메타 1개 = 사용자 데이터 수천 개'],
    ['⑥ 끝은 품위 있게', 'spare 고갈 → read-only EOL — 쓰기는 멈춰도 데이터는 지킨다'],
  ];
  return (
    <g>
      <SceneTitle n={6} text="원칙 요약 — media fail 대응의 6계명" />
      {lines.map((l, i) => (
        <g key={i} opacity={t >= 15 + i * 16 ? 1 : 0.12}>
          <Cell x={240} y={240 + i * 98} w={1440} h={84} stroke={t >= 15 + i * 16 ? '#64748b' : '#334155'} rx={10} />
          <Label x={275} y={274 + i * 98} size={22} color={ACTIVE} weight={700}>{l[0]}</Label>
          <Label x={275} y={304 + i * 98} size={22} color="#94a3b8">{l[1]}</Label>
        </g>
      ))}
    </g>
  );
};

// ─── 조립 ───
const CAPTIONS: {at: number; text: string}[] = [
  {at: 0, text: 'media fail 지도: 쓰기(A) · 읽기(B) · 열화 원인(C) · 시스템(D) — ack 전/후가 운명을 가른다'},
  {at: P1, text: 'A. 쓰기 실패: ack 전이라 데이터 안전 — 재기록 → rebuild → 격리 (FR-5.2)'},
  {at: P1 + P2, text: 'B. 읽기 실패: 예방 reclaim → UECC면 에스컬레이션 → 그래도 실패면 정직한 media error (FR-8)'},
  {at: P1 + P2 + P3, text: 'C. 원인별 예방: wear→WL · retention→patrol · disturb→read count · SPO→부팅 무효화'},
  {at: P1 + P2 + P3 + P4, text: 'D. 시스템 수준: 메타는 이중화+CRC (FR-8.4) · spare 고갈이면 EOL read-only (FR-7.4)'},
  {at: P1 + P2 + P3 + P4 + P5, text: '6계명: ack 전은 공짜 · ack 후는 예방 · 복구는 에스컬레이션 · 실패는 정직하게'},
];

const MediaFailView: React.FC = () => {
  const frame = useCurrentFrame();
  let ci = 0;
  CAPTIONS.forEach((c, i) => { if (frame >= c.at) ci = i; });
  const b = [P1, P1 + P2, P1 + P2 + P3, P1 + P2 + P3 + P4, P1 + P2 + P3 + P4 + P5];
  const sceneIdx = frame < b[0] ? 1 : frame < b[1] ? 2 : frame < b[2] ? 3 : frame < b[3] ? 4 : frame < b[4] ? 5 : 6;
  return (
    <AbsoluteFill style={{backgroundColor: '#0f172a'}}>
      <svg width="100%" height="100%" viewBox="0 0 1920 1080">
        <Title frame={frame} title="Media Fail — 시나리오별 처리"
          subtitle="FR-5 · FR-8 · FR-7.4 — program/erase fail · RBER~UECC · 열화 예방 · 메타 보호 · EOL" />
        <PageBadge n={sceneIdx} total={6} />
        <Sequence from={0} durationInFrames={P1} layout="none"><SceneMap /></Sequence>
        <Sequence from={P1} durationInFrames={P2} layout="none"><SceneWrite /></Sequence>
        <Sequence from={P1 + P2} durationInFrames={P3} layout="none"><SceneRead /></Sequence>
        <Sequence from={P1 + P2 + P3} durationInFrames={P4} layout="none"><SceneCause /></Sequence>
        <Sequence from={P1 + P2 + P3 + P4} durationInFrames={P5} layout="none"><SceneSystem /></Sequence>
        <Sequence from={P1 + P2 + P3 + P4 + P5} durationInFrames={P6} layout="none"><ScenePrinciples /></Sequence>
        <Caption index={ci} total={CAPTIONS.length} text={CAPTIONS[ci].text} />
      </svg>
    </AbsoluteFill>
  );
};

export const mediaFailVideo: VideoDef = {
  id: 'MediaFailHandling',
  durationInFrames: DURATION,
  component: MediaFailView,
  defaultProps: {},
};
