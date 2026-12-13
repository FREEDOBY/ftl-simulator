import React from 'react';
import {AbsoluteFill, Sequence, interpolate, useCurrentFrame} from 'remotion';
import type {VideoDef} from '../../arch/types';
import {Title} from '../../arch/ArchVideo';
import {ACTIVE, Caption, Cell, FILLED, Label, PageBadge} from '../../arch/dataviz';

/**
 * C1 — JobScheduler = FTL Framework. 실행 모델을 5장면으로 분해.
 *  ① 구조: 생산자(모듈) / 클래스별 ready 큐 / 이벤트 루프 / descriptor 풀
 *  ② Job 생애주기: 등록 → pick → step() → CONTINUE·WAIT_NAND·DONE
 *  ③ 디스패치 정책: strict priority + 수위 연동 동적 가중치 (FR-3.4/3.5)
 *  ④ Backpressure: 고정 풀 고갈 = 수용 중단, GC/META 예약 (FR-3.1)
 *  ⑤ Quiesce: 디스패치 중단 → 배수 → 스냅샷 → resume (FR-2.4/6.1)
 * 근거 문서: design/job_scheduler_design.md
 */

const F1 = 160, F2 = 200, F3 = 170, F4 = 130, F5 = 140;
const DURATION = F1 + F2 + F3 + F4 + F5;

const QUEUES = ['HOST_FG', 'FLUSH', 'GC', 'WL', 'RECLAIM', 'FOLD', 'PATROL', 'META'];
const MONO = 'Consolas, monospace';

const SceneTitle: React.FC<{n: number; text: string}> = ({n, text}) => (
  <Label x={240} y={180} size={26} color="#e2e8f0" weight={700}>
    장면 {n}/5 — {text}
  </Label>
);

const Code: React.FC<{x: number; y: number; size?: number; color?: string; children: React.ReactNode}> =
  ({x, y, size = 15, color = '#93c5fd', children}) => (
    <text x={x} y={y} fill={color} fontSize={size} style={{fontFamily: MONO}}>{children}</text>
  );

// ─── 장면 1: 구조 ───
const PRODUCERS = [
  {name: 'RequestDispatcher', note: 'host R/W/trim/flush', lane: 0},
  {name: 'GarbageCollector', note: 'superpage 이동 Job', lane: 2},
  {name: 'WearLeveler', note: 'static WL 이동', lane: 3},
  {name: 'ReadReclaimer', note: 'reclaim · patrol', lane: 4},
  {name: 'SlcCacheManager', note: 'fold', lane: 5},
  {name: 'MetaRecovery', note: '체크포인트 세그먼트', lane: 7},
];
const LANE_Y = (i: number) => 252 + i * 58;

const SceneStruct: React.FC = () => {
  const t = useCurrentFrame();
  return (
    <g>
      <SceneTitle n={1} text="구조 — 모듈은 Job 생산자, 큐·루프·실행은 JobScheduler 소유" />
      {/* 생산자 (모듈) */}
      <Label x={240} y={238} size={15} color="#94a3b8" weight={700}>Job 생산자 (모듈) — 등록만 한다</Label>
      {PRODUCERS.map((p, i) => (
        <g key={i} opacity={t >= 15 + i * 5 ? 1 : 0.15}>
          <Cell x={240} y={250 + i * 74} w={310} h={60} stroke="#fb923c" rx={8} />
          <Label x={395} y={275 + i * 74} size={15} anchor="middle" color="#e2e8f0" weight={700}>{p.name}</Label>
          <Label x={395} y={297 + i * 74} size={12} anchor="middle" color="#94a3b8">{p.note}</Label>
          {t >= 125 ? (
            <line x1={552} y1={280 + i * 74} x2={636} y2={LANE_Y(p.lane) + 20}
              stroke="#64748b" strokeWidth={1.5} strokeDasharray="4 4" />
          ) : null}
        </g>
      ))}
      {/* 클래스별 ready 큐 */}
      <Label x={640} y={238} size={15} color="#94a3b8" weight={700}>클래스별 ready 큐 (FIFO)</Label>
      {QUEUES.map((q, i) => (
        <g key={q} opacity={t >= 45 + i * 4 ? 1 : 0.15}>
          <Label x={752} y={LANE_Y(i) + 26} size={14} anchor="end" color="#e2e8f0" weight={700}>{q}</Label>
          {Array.from({length: 4}, (_, s) => (
            <Cell key={s} x={764 + s * 70} y={LANE_Y(i)} w={64} h={40}
              fill={s < (i === 0 ? 3 : i === 2 ? 2 : 1) ? 'rgba(96,165,250,0.15)' : 'none'}
              stroke="#475569" rx={5} />
          ))}
        </g>
      ))}
      {/* 이벤트 루프 */}
      <g opacity={t >= 75 ? 1 : 0.15}>
        <Cell x={1180} y={250} w={500} h={200} stroke={ACTIVE} rx={12} fill="rgba(251,191,36,0.05)" />
        <Label x={1430} y={280} size={17} anchor="middle" color={ACTIVE} weight={700}>JobScheduler 이벤트 루프 (단일 스레드)</Label>
        <Code x={1220} y={318}>while (running) {'{'}</Code>
        <Code x={1250} y={346}>drain_events();   // 완료 이벤트 소진·resume</Code>
        <Code x={1250} y={374}>job = pick();     // §디스패치 정책</Code>
        <Code x={1250} y={402}>switch (job.step(job)) ...</Code>
        <Code x={1220} y={430}>{'}'}</Code>
        {t >= 130 ? (
          <line x1={1050} y1={430} x2={1176} y2={370} stroke={ACTIVE} strokeWidth={2.5} strokeDasharray="6 4" />
        ) : null}
      </g>
      {/* 이벤트 큐 · descriptor 풀 */}
      <g opacity={t >= 100 ? 1 : 0.15}>
        <Cell x={1180} y={478} w={500} h={56} stroke="#34d399" rx={10} />
        <Label x={1430} y={512} size={15} anchor="middle" color="#34d399" weight={700}>이벤트 큐 — NAND 완료 (nand_req* 반환)</Label>
      </g>
      <g opacity={t >= 115 ? 1 : 0.15}>
        <Cell x={1180} y={560} w={500} h={76} stroke="#e879f9" rx={10} />
        <Label x={1430} y={590} size={15} anchor="middle" color="#f0abfc" weight={700}>descriptor 고정 풀 — job / nand_req</Label>
        <Label x={1430} y={614} size={12} anchor="middle" color="#94a3b8">malloc 금지 · 클래스별 예약분 (GC/META)</Label>
      </g>
      <Label x={240} y={740} size={16} color={t >= 140 ? '#e2e8f0' : '#334155'} weight={700}>
        모듈이 각자 실행 흐름을 가지면 QoS 제어 불가 — 실행 컨텍스트는 이 루프 하나뿐이다 (host I/O 포함)
      </Label>
    </g>
  );
};

// ─── 장면 2: Job 생애주기 ───
const SceneLifecycle: React.FC = () => {
  const t = useCurrentFrame();
  const ST = [20, 45, 70, 95, 120, 145, 170, 188]; // 단계 시점
  const cur = ST.filter((s) => t >= s).length - 1;
  const stations = [
    {x: 240, y: 280, w: 340, title: '① Job 등록', sub: 'GarbageCollector가 descriptor 작성 — cls=GC, step, ctx'},
    {x: 660, y: 280, w: 300, title: '② ready 큐 [GC] 삽입', sub: 'FIFO 대기'},
    {x: 1040, y: 280, w: 340, title: '③ pick() → step() 실행', sub: '상태 전이 1회 = 다음 NAND까지의 CPU 작업'},
    {x: 1460, y: 280, w: 300, title: '④ return WAIT_NAND', sub: 'NAND req 발행 → suspend'},
    {x: 1460, y: 500, w: 300, title: '⑤ suspend 상태', sub: '어느 큐에도 없음 — pending_nand=1'},
    {x: 1040, y: 500, w: 340, title: '⑥ NAND 완료 이벤트', sub: 'drain_events: pending_nand 0 → ready 복귀'},
    {x: 660, y: 500, w: 300, title: '⑦ 재디스패치 → step()', sub: '상태머신 다음 전이'},
    {x: 240, y: 500, w: 340, title: '⑧ return DONE', sub: 'on_done 콜백 → descriptor 반납'},
  ];
  return (
    <g>
      <SceneTitle n={2} text="Job 생애주기 — 등록 → 디스패치 → suspend/resume → 완료" />
      {stations.map((s, i) => {
        const on = t >= ST[i];
        const active = cur === i;
        return (
          <g key={i} opacity={on ? 1 : 0.18}>
            <Cell x={s.x} y={s.y} w={s.w} h={90} stroke={active ? ACTIVE : on ? '#64748b' : '#334155'} rx={10}
              fill={active ? 'rgba(251,191,36,0.1)' : 'none'} />
            <Label x={s.x + s.w / 2} y={s.y + 36} size={16} anchor="middle"
              color={active ? ACTIVE : '#e2e8f0'} weight={700}>{s.title}</Label>
            <Label x={s.x + s.w / 2} y={s.y + 64} size={12} anchor="middle" color="#94a3b8">{s.sub}</Label>
          </g>
        );
      })}
      {/* 경로 화살표 */}
      {[
        [580, 325, 656, 325], [960, 325, 1036, 325], [1380, 325, 1456, 325],
        [1610, 374, 1610, 496], [1456, 545, 1384, 545], [1036, 545, 964, 545], [656, 545, 584, 545],
      ].map(([x1, y1, x2, y2], i) => (
        <line key={i} x1={x1} y1={y1} x2={x2} y2={y2}
          stroke={cur > i ? ACTIVE : '#334155'} strokeWidth={3} strokeLinecap="round" />
      ))}
      {/* step() 계약 요약 */}
      <g opacity={t >= 60 ? 1 : 0.15}>
        <rect x={240} y={660} width={1440} height={120} rx={12} fill="#1e293b" />
        <Code x={280} y={706} size={16} color="#e2e8f0">step(job) → JOB_CONTINUE  = CPU 작업 남음 → ready 재삽입 (다른 Job에 양보)</Code>
        <Code x={280} y={734} size={16} color="#e2e8f0">          → JOB_WAIT_NAND = NAND 발행함 → suspend (완료 이벤트가 깨움)</Code>
        <Code x={280} y={762} size={16} color="#e2e8f0">          → JOB_DONE      = 종료 → on_done, descriptor 반납</Code>
      </g>
      <Label x={240} y={830} size={15} color={t >= 150 ? '#94a3b8' : '#334155'}>
        step() 안에서 블로킹 금지 — 긴 CPU 작업은 ctx에 오프셋 저장 후 CONTINUE로 쪼갠다 · 상태는 descriptor(ctx)에만
      </Label>
    </g>
  );
};

// ─── 장면 3: 디스패치 정책 ───
const SceneDispatch: React.FC = () => {
  const t = useCurrentFrame();
  const freeLv = interpolate(t, [40, 90], [0.7, 0.12], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const urgent = t >= 95;
  const idle = t >= 130;
  const gcW = interpolate(t, [40, 90], [0.25, 0.85], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const bg = [
    {name: 'GC', w: gcW, hot: t >= 50},
    {name: 'WL', w: 0.2, hot: false},
    {name: 'RECLAIM', w: 0.3, hot: false},
    {name: 'FOLD', w: idle ? 0.7 : 0.25, hot: idle},
    {name: 'PATROL', w: idle ? 0.5 : 0.15, hot: idle},
    {name: 'META', w: idle ? 0.45 : 0.2, hot: idle},
  ];
  return (
    <g>
      <SceneTitle n={3} text="디스패치 정책 — strict priority + 수위 연동 동적 가중치 (FR-3.4)" />
      {/* 1단계: strict */}
      <Label x={240} y={255} size={16} color="#e2e8f0" weight={700}>1단계 — strict priority (항상 우선)</Label>
      <Cell x={240} y={270} w={250} h={56} stroke={urgent ? '#475569' : ACTIVE} rx={8}
        fill={urgent ? 'none' : 'rgba(251,191,36,0.1)'} />
      <Label x={365} y={305} size={16} anchor="middle" color={urgent ? '#94a3b8' : ACTIVE} weight={700}>HOST_FG</Label>
      <Cell x={510} y={270} w={200} h={56} stroke="#64748b" rx={8} />
      <Label x={610} y={305} size={16} anchor="middle" color="#cbd5e1" weight={700}>FLUSH</Label>
      {urgent ? (
        <g>
          <Cell x={740} y={270} w={300} h={56} stroke="#f87171" rx={8} fill="rgba(248,113,113,0.12)" />
          <Label x={890} y={295} size={16} anchor="middle" color="#f87171" weight={700}>urgent-GC</Label>
          <Label x={890} y={316} size={11} anchor="middle" color="#f87171">free 임계 이하 — HOST보다 우선 (교착 방지, FR-3.1)</Label>
        </g>
      ) : null}
      {/* 2단계: weighted RR */}
      <Label x={240} y={392} size={16} color="#e2e8f0" weight={700}>2단계 — 배경 클래스 weighted round-robin (가중치 = 수위 연동 동적)</Label>
      {bg.map((b, i) => (
        <g key={b.name}>
          <Label x={352} y={428 + i * 52} size={14} anchor="end" color={b.hot ? ACTIVE : '#cbd5e1'} weight={700}>{b.name}</Label>
          <Cell x={368} y={410 + i * 52} w={620} h={28} stroke="#334155" rx={5} />
          <rect x={370} y={412 + i * 52} width={616 * b.w} height={24} rx={4}
            fill={b.hot ? ACTIVE : '#475569'} opacity={b.hot ? 0.9 : 0.6} />
        </g>
      ))}
      <Label x={368} y={742} size={13} color="#64748b">기아 방지: 배경 클래스마다 최소 보장 슬롯(1/N tick) — patrol 주기 보장 (FR-8.2)</Label>
      {/* 신호 게이지 */}
      <Label x={1180} y={392} size={16} color="#e2e8f0" weight={700}>가중치를 움직이는 신호</Label>
      <Label x={1180} y={432} size={14} color="#cbd5e1">free block 수위</Label>
      <Cell x={1180} y={444} w={500} h={30} stroke="#334155" rx={5} />
      <rect x={1182} y={446} width={496 * freeLv} height={26} rx={4}
        fill={freeLv < 0.2 ? '#f87171' : '#34d399'} />
      <Label x={1690} y={466} size={13} anchor="end" color={freeLv < 0.2 ? '#f87171' : '#64748b'}>
        {freeLv < 0.2 ? '임계 이하!' : ''}
      </Label>
      <Label x={1180} y={520} size={14} color="#cbd5e1">↓ free 하락 → GC 가중치 ↑ · SLC 수위 ↑ → FOLD ↑ · P/E 편차 → WL ↑</Label>
      <Cell x={1180} y={548} w={500} h={56} stroke={idle ? ACTIVE : '#334155'} rx={8}
        fill={idle ? 'rgba(251,191,36,0.08)' : 'none'} />
      <Label x={1430} y={583} size={15} anchor="middle" color={idle ? ACTIVE : '#64748b'} weight={700}>
        idle 감지 (ready 큐 공백 지속) → FOLD·PATROL·META·배경 GC 승격 (FR-3.5)
      </Label>
    </g>
  );
};

// ─── 장면 4: Backpressure ───
const SceneBackpressure: React.FC = () => {
  const t = useCurrentFrame();
  const used = Math.min(14, Math.floor(Math.max(0, t - 20) / 3)); // 호스트가 일반 풀 14개를 소모
  const exhausted = used >= 14;
  const gcOk = t >= 95;
  return (
    <g>
      <SceneTitle n={4} text="Backpressure — descriptor 풀 고갈이 곧 흐름 제어 (FR-3.1)" />
      <Label x={240} y={260} size={16} color="#e2e8f0" weight={700}>job descriptor 풀 (고정 크기 20 — malloc 없음)</Label>
      {Array.from({length: 20}, (_, i) => {
        const reserved = i >= 14; // GC/META 예약분
        const occupied = !reserved && i < used;
        const gcUse = reserved && gcOk && i === 14;
        return (
          <g key={i}>
            <Cell x={240 + (i % 10) * 76} y={280 + Math.floor(i / 10) * 66} w={66} h={56}
              fill={occupied ? FILLED : gcUse ? 'rgba(251,191,36,0.25)' : 'none'}
              stroke={reserved ? '#fb923c' : '#475569'} rx={6} />
            {occupied ? (
              <Label x={273 + (i % 10) * 76} y={314 + Math.floor(i / 10) * 66} size={11} anchor="middle" color="#0f172a" weight={700}>host</Label>
            ) : gcUse ? (
              <Label x={273 + (i % 10) * 76} y={314 + Math.floor(i / 10) * 66} size={11} anchor="middle" color={ACTIVE} weight={700}>GC!</Label>
            ) : reserved ? (
              <Label x={273 + (i % 10) * 76} y={314 + Math.floor(i / 10) * 66} size={10} anchor="middle" color="#fb923c">예약</Label>
            ) : null}
          </g>
        );
      })}
      <Label x={1020} y={312} size={13} color="#fb923c" weight={700}>← GC/META 예약분 (호스트는 못 씀)</Label>
      <Label x={240} y={470} size={16} color={exhausted ? '#f87171' : '#334155'} weight={700}>
        🚫 일반 풀 고갈 → RequestDispatcher가 호스트 수용 중단 (자연스러운 큐 깊이 제한)
      </Label>
      <Label x={240} y={510} size={16} color={gcOk ? ACTIVE : '#334155'} weight={700}>
        ✓ 그래도 GC Job은 예약분으로 등록 성공 → free block 생산 → 풀 회복
      </Label>
      <g opacity={t >= 110 ? 1 : 0}>
        <rect x={240} y={580} width={1440} height={96} rx={12} fill="#1e293b" />
        <Label x={960} y={618} size={18} anchor="middle" color="#e2e8f0" weight={700}>
          예약이 없다면: 호스트 Job이 풀을 다 먹음 → free 만들 GC Job을 등록 못 함 → 영구 교착
        </Label>
        <Label x={960} y={652} size={14} anchor="middle" color="#94a3b8">
          nand_req 풀 고갈은 더 가볍다 — step()이 CONTINUE로 물러났다 재시도 (FR-3.1 "쓰기 영구 블로킹 금지")
        </Label>
      </g>
    </g>
  );
};

// ─── 장면 5: Quiesce ───
const SceneQuiesce: React.FC = () => {
  const t = useCurrentFrame();
  const locked = t >= 40;
  const pend = Math.max(0, 3 - Math.floor(Math.max(0, t - 60) / 12));
  const drained = t >= 96;
  const resumed = t >= 125;
  return (
    <g>
      <SceneTitle n={5} text="Quiesce — 배수(drain): flush·체크포인트의 공통 프리미티브" />
      <Label x={240} y={262} size={16} color="#94a3b8">예: Flush 명령 (FR-2.4) — HOST_WR 클래스의 정합 시점이 필요하다</Label>
      {/* 단계 박스 */}
      {[
        {y: 300, title: '1. 신규 디스패치 중단', note: '해당 클래스 ready 큐 잠금', on: locked && !resumed, done: t >= 60},
        {y: 410, title: `2. pending_nand 배수 — 미완료 ${pend}건`, note: 'drain_events()만 반복, 전부 0이 될 때까지', on: t >= 60 && !drained, done: drained},
        {y: 520, title: '3. 정합 스냅샷', note: '버퍼 영속화 → ack / 체크포인트 기록 (FR-6.1)', on: drained && !resumed, done: resumed},
        {y: 630, title: '4. resume', note: '잠금 해제 — 디스패치 재개', on: resumed, done: false},
      ].map((s, i) => (
        <g key={i}>
          <Cell x={240} y={s.y} w={760} h={84} stroke={s.on ? ACTIVE : s.done ? '#34d399' : '#334155'} rx={10}
            fill={s.on ? 'rgba(251,191,36,0.08)' : 'none'} />
          <Label x={270} y={s.y + 36} size={17} color={s.on ? ACTIVE : s.done ? '#34d399' : '#64748b'} weight={700}>
            {s.done && i < 3 ? `${s.title} ✓` : s.title}
          </Label>
          <Label x={270} y={s.y + 62} size={13} color="#94a3b8">{s.note}</Label>
        </g>
      ))}
      {/* 용도 목록 */}
      <Cell x={1080} y={300} w={600} h={300} stroke="#475569" rx={12} />
      <Label x={1110} y={338} size={16} color="#e2e8f0" weight={700}>quiesce를 쓰는 곳</Label>
      <Label x={1110} y={382} size={14} color="#cbd5e1">· Flush/FUA — HOST_WR 배수 → 버퍼 영속화 → ack (FR-2.4)</Label>
      <Label x={1110} y={418} size={14} color="#cbd5e1">· 체크포인트 — 매핑 변경 클래스 배수 → 스냅샷 (FR-6.1)</Label>
      <Label x={1110} y={454} size={14} color="#cbd5e1">· 안전 종료</Label>
      <Label x={1110} y={508} size={13} color="#64748b">SPO는 반대 — 부팅 시 Job 풀이 빈 상태에서 시작:</Label>
      <Label x={1110} y={536} size={13} color="#64748b">미완 Job = "ack 안 된 쓰기"로 자연 소멸 (FR-6.3 의미론)</Label>
      {resumed ? (
        <Label x={240} y={770} size={16} color="#e2e8f0" weight={700}>
          단일 루프 + quiesce = 락 없는 정합 시점 — 실행이 결정적이라 SPO 주입 재현 테스트가 가능하다
        </Label>
      ) : null}
    </g>
  );
};

// ─── 조립 ───
const CAPTIONS: {at: number; text: string}[] = [
  {at: 0, text: '모듈은 Job 생산자일 뿐 — 큐·루프·실행 컨텍스트는 JobScheduler가 단독 소유 (FTL framework)'},
  {at: F1, text: 'Job 생애주기: 등록 → pick → step() — CONTINUE / WAIT_NAND(suspend) / DONE, 완료 이벤트가 깨운다'},
  {at: F1 + F2, text: '디스패치: HOST_FG·FLUSH strict 우선 + 배경은 수위 연동 동적 가중치 — urgent-GC·idle 승격 (FR-3.4/3.5)'},
  {at: F1 + F2 + F3, text: '고정 풀 고갈 = backpressure — GC/META 예약으로 "free 만들 Job을 못 만드는" 교착 방지 (FR-3.1)'},
  {at: F1 + F2 + F3 + F4, text: 'quiesce: 디스패치 중단 → pending 배수 → 정합 스냅샷 → resume — flush·체크포인트 공통 (FR-2.4/6.1)'},
];

const JobSchedulerFrameworkView: React.FC = () => {
  const frame = useCurrentFrame();
  let ci = 0;
  CAPTIONS.forEach((c, i) => { if (frame >= c.at) ci = i; });
  const sceneIdx =
    frame < F1 ? 1 : frame < F1 + F2 ? 2 : frame < F1 + F2 + F3 ? 3 : frame < F1 + F2 + F3 + F4 ? 4 : 5;
  return (
    <AbsoluteFill style={{backgroundColor: '#0f172a'}}>
      <svg width="100%" height="100%" viewBox="0 0 1920 1080">
        <Title frame={frame} title="JobScheduler — FTL Framework (중앙 실행 엔진)"
          subtitle="run-to-completion 협조 스케줄링 · 선점 없음 · 동적 할당 없음 — design/job_scheduler_design.md" />
        <PageBadge n={sceneIdx} total={5} />
        <Sequence from={0} durationInFrames={F1} layout="none"><SceneStruct /></Sequence>
        <Sequence from={F1} durationInFrames={F2} layout="none"><SceneLifecycle /></Sequence>
        <Sequence from={F1 + F2} durationInFrames={F3} layout="none"><SceneDispatch /></Sequence>
        <Sequence from={F1 + F2 + F3} durationInFrames={F4} layout="none"><SceneBackpressure /></Sequence>
        <Sequence from={F1 + F2 + F3 + F4} durationInFrames={F5} layout="none"><SceneQuiesce /></Sequence>
        <Caption index={ci} total={CAPTIONS.length} text={CAPTIONS[ci].text} />
      </svg>
    </AbsoluteFill>
  );
};

export const jobSchedulerFrameworkVideo: VideoDef = {
  id: 'JobSchedulerFramework',
  durationInFrames: DURATION,
  component: JobSchedulerFrameworkView,
  defaultProps: {},
};
