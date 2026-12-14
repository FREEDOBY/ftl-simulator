import React from 'react';
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import type {ArchModule, FlowSpec, VideoDef} from './types';
import {BOUNDARIES, MODULES, moduleById, NODE_H, NODE_W} from './layout';

const BG = '#0f172a';
const ACTIVE = '#fbbf24';
const DONE_ARROW = '#94a3b8';
const DIM_OPACITY = 0.25;

const FONT = 'Segoe UI, sans-serif';

/* ---------- 공용 렌더 조각 ---------- */

export const ModuleBox: React.FC<{
  m: ArchModule;
  opacity: number;
  pulse: number;
}> = ({m, opacity, pulse}) => {
  const w = m.w ?? NODE_W;
  const scale = 1 + 0.06 * pulse;
  const border = pulse > 0.01 ? ACTIVE : m.color;
  return (
    <g transform={`translate(${m.x}, ${m.y}) scale(${scale})`} opacity={opacity}>
      <rect x={-w / 2} y={-NODE_H / 2} width={w} height={NODE_H} rx={12}
        fill="#1e293b" stroke={border} strokeWidth={pulse > 0.01 ? 5 : 2.5} />
      <text y={m.sub ? -8 : 8} fill="#f1f5f9" fontSize={22} fontWeight={700}
        textAnchor="middle" style={{fontFamily: FONT}}>{m.label}</text>
      {m.sub ? (
        <text y={24} fill="#94a3b8" fontSize={22} textAnchor="middle"
          style={{fontFamily: FONT}}>{m.sub}</text>
      ) : null}
    </g>
  );
};

// 사각형 경계와의 실제 교차점 — 와이드 박스(w=1100)의 대각선 화살표가
// 박스 밖 엉뚱한 지점에서 출발하지 않도록 변 단위로 계산한다.
const edgePoint = (from: ArchModule, to: ArchModule) => {
  const w = (from.w ?? NODE_W) / 2;
  const h = NODE_H / 2;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const t = 1 / Math.max(Math.abs(dx) / w, Math.abs(dy) / h, 1e-9);
  const k = Math.min(t + 5 / len, 0.48);
  return {x: from.x + dx * k, y: from.y + dy * k};
};

const Arrow: React.FC<{
  from: ArchModule;
  to: ArchModule;
  progress: number;
  active: boolean;
  label?: string;
}> = ({from, to, progress, active, label}) => {
  if (progress <= 0) return null;
  const s = edgePoint(from, to);
  const e = edgePoint(to, from);
  const cx = s.x + (e.x - s.x) * progress;
  const cy = s.y + (e.y - s.y) * progress;
  const angle = (Math.atan2(e.y - s.y, e.x - s.x) * 180) / Math.PI;
  const color = active ? ACTIVE : DONE_ARROW;
  return (
    <g>
      <line x1={s.x} y1={s.y} x2={cx} y2={cy} stroke={color}
        strokeWidth={active ? 5 : 3} strokeLinecap="round" />
      <polygon points="0,-8 16,0 0,8" fill={color}
        transform={`translate(${cx}, ${cy}) rotate(${angle})`} />
    </g>
  );
};

/** 모듈 박스 위 레이어에 그려지는 화살표 라벨 (가림 방지) */
const ArrowLabel: React.FC<{
  from: ArchModule;
  to: ArchModule;
  visible: boolean;
  active: boolean;
  label?: string;
}> = ({from, to, visible, active, label}) => {
  if (!label || !visible) return null;
  const s = edgePoint(from, to);
  const e = edgePoint(to, from);
  const mx = (s.x + e.x) / 2;
  const my = (s.y + e.y) / 2;
  // 수직에 가까운 화살표는 라벨을 선 옆으로 — 좁은 상하 틈에서 박스 글자와 겹치지 않게
  const vertical = Math.abs(e.x - s.x) < 60;
  return (
    <text x={vertical ? mx + 16 : mx} y={vertical ? my + 8 : my - 12}
      fill={active ? ACTIVE : '#cbd5e1'} fontSize={22} fontWeight={600}
      textAnchor={vertical ? 'start' : 'middle'} style={{fontFamily: FONT}}
      stroke={BG} strokeWidth={6} paintOrder="stroke" opacity={active ? 1 : 0.75}>
      {label}
    </text>
  );
};

export const Title: React.FC<{title: string; subtitle?: string; frame: number}> = ({title, subtitle, frame}) => (
  <>
    <text x={960} y={62} fill="#f8fafc" fontSize={40} fontWeight={800} textAnchor="middle"
      opacity={interpolate(frame, [0, 15], [0, 1], {extrapolateRight: 'clamp'})}
      style={{fontFamily: FONT}}>{title}</text>
    {subtitle ? (
      <text x={960} y={100} fill="#94a3b8" fontSize={22} textAnchor="middle"
        opacity={interpolate(frame, [5, 20], [0, 1], {extrapolateRight: 'clamp'})}
        style={{fontFamily: FONT}}>{subtitle}</text>
    ) : null}
  </>
);

/* ---------- 정적뷰: 전체 아키텍처 조립 ---------- */

const STATIC_DURATION = 270;

const StaticArchView: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  return (
    <AbsoluteFill
      style={{
        backgroundColor: BG,
        scale: 1.036
      }}
    >
      <svg width="100%" height="100%" viewBox="0 0 1920 1080">
        <Title frame={frame} title="FTL Module Architecture — 정적 뷰"
          subtitle="HostMock [MOCK] · FTL 15모듈 [실제 구현] · NandMock [MOCK]" />
        {MODULES.map((m, i) => {
          const start = 20 + m.row * 22;
          const appear = spring({frame: frame - start - (i % 4) * 3, fps,
            config: {damping: 200}, durationInFrames: 18});
          return <ModuleBox key={m.id} m={m} opacity={appear} pulse={0} />;
        })}
        {BOUNDARIES.map((b) => (
          <text key={b.y} x={960} y={b.y} fill="#64748b" fontSize={22}
            textAnchor="middle" style={{fontFamily: FONT}}
            opacity={interpolate(frame, [20 + b.row * 22, 40 + b.row * 22], [0, 1],
              {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})}>
            ── {b.text} ──
          </text>
        ))}
      </svg>
    </AbsoluteFill>
  );
};

export const staticArchVideo: VideoDef = {
  id: 'Architecture',
  durationInFrames: STATIC_DURATION,
  component: StaticArchView,
  defaultProps: {},
};

/* ---------- 동적뷰: 전체 배치 위에 유스케이스 활성화 ---------- */

const INTRO = 30;
const STEP = 45;
const OUTRO = 30;

const FlowView: React.FC<{spec: FlowSpec}> = ({spec}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const currentStep = Math.floor((frame - INTRO) / STEP);

  // 이 유스케이스에 참여하는 모듈 전체 (영상 내내 밝게, 나머지는 흐리게)
  const participants = new Set<string>();
  spec.steps.forEach((s) => {
    participants.add(s.from);
    participants.add(s.to);
  });

  const caption =
    currentStep >= 0 && currentStep < spec.steps.length
      ? spec.steps[currentStep].note ?? ''
      : '';

  return (
    <AbsoluteFill style={{backgroundColor: BG}}>
      <svg width="100%" height="100%" viewBox="0 0 1920 1080">
        <Title frame={frame} title={spec.title} subtitle={spec.subtitle} />

        {/* 화살표 (모듈 아래 깔림) */}
        {spec.steps.map((step, i) => {
          const start = INTRO + i * STEP;
          const progress = interpolate(frame, [start, start + STEP * 0.5], [0, 1],
            {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
          return (
            <Arrow key={i} from={moduleById[step.from]} to={moduleById[step.to]}
              progress={progress} active={i === currentStep} />
          );
        })}

        {/* 전체 모듈 상시 배치 — 참여 모듈만 활성 */}
        {MODULES.map((m, i) => {
          const appear = spring({frame: frame - i * 1.5, fps,
            config: {damping: 200}, durationInFrames: 15});
          const base = participants.has(m.id) ? 1 : DIM_OPACITY;
          let pulse = 0;
          if (currentStep >= 0 && currentStep < spec.steps.length &&
              spec.steps[currentStep].to === m.id) {
            const local = frame - (INTRO + currentStep * STEP);
            pulse = interpolate(local, [STEP * 0.4, STEP * 0.6, STEP], [0, 1, 0],
              {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
          }
          return <ModuleBox key={m.id} m={m} opacity={appear * base} pulse={pulse} />;
        })}

        {/* 화살표 라벨 — 모듈 위 레이어 */}
        {spec.steps.map((step, i) => (
          <ArrowLabel key={`l${i}`} from={moduleById[step.from]} to={moduleById[step.to]}
            visible={frame > INTRO + i * STEP + STEP * 0.25}
            active={i === currentStep} label={step.label} />
        ))}

        {/* 하단 스텝 캡션 */}
        {caption ? (
          <>
            <rect x={210} y={975} width={1500} height={62} rx={12} fill="#1e293b" opacity={0.95} />
            <text x={960} y={1015} fill={ACTIVE} fontSize={26} fontWeight={600}
              textAnchor="middle" style={{fontFamily: FONT}}>
              {`Step ${currentStep + 1}/${spec.steps.length} — ${caption}`}
            </text>
          </>
        ) : null}
      </svg>
    </AbsoluteFill>
  );
};

/** 동적뷰 FlowSpec → 레지스트리 항목 */
export const flowVideo = (spec: FlowSpec): VideoDef => ({
  id: spec.id,
  durationInFrames: INTRO + spec.steps.length * STEP + OUTRO,
  component: FlowView,
  defaultProps: {spec},
});
