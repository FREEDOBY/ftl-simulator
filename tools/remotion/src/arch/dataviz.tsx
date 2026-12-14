import React from 'react';
import {MODULES} from './layout';
import {ModuleBox} from './ArchVideo';

export const FONT = 'Segoe UI, sans-serif';
export const ACTIVE = '#fbbf24';
export const FILLED = '#60a5fa'; // 기록된 데이터
export const INVALID = '#475569'; // invalid 페이지
export const EMPTY_STROKE = '#334155';

/** 데이터 과정 영상의 페이즈 1개 */
export type Phase = {
  start: number; // 시작 프레임
  caption: string;
  active: string[]; // 활성 모듈 id (MiniArch 하이라이트)
};

export const phaseOf = (frame: number, phases: Phase[]): number => {
  let idx = -1;
  for (let i = 0; i < phases.length; i++) if (frame >= phases[i].start) idx = i;
  return idx;
};

/**
 * 좌측 미니 아키텍처 — 핵심 규칙 유지: 전 모듈 상시 배치, 참여 모듈만 활성.
 * 데이터 패널 영상에서 "지금 어느 모듈의 일인가"를 보여주는 맥락 지도.
 */
export const MiniArch: React.FC<{active: Set<string>}> = ({active}) => (
  <g transform="translate(10, 120) scale(0.285)">
    {MODULES.map((m) => (
      <ModuleBox key={m.id} m={m} opacity={active.has(m.id) ? 1 : 0.22} pulse={0} />
    ))}
  </g>
);

/** 우상단 장면(페이지) 번호 배지 — 장면 분할 영상 공통 */
export const PageBadge: React.FC<{n: number; total: number}> = ({n, total}) => (
  <>
    <rect x={1756} y={158} width={124} height={46} rx={10} fill="#1e293b" stroke="#475569" />
    <text x={1818} y={190} fill="#e2e8f0" fontSize={24} fontWeight={700} textAnchor="middle"
      style={{fontFamily: FONT}}>
      {n} / {total}
    </text>
  </>
);

/** 하단 스텝 캡션 (동적뷰와 동일 스타일) */
export const Caption: React.FC<{index: number; total: number; text: string}> = ({index, total, text}) => (
  <>
    <rect x={210} y={975} width={1500} height={62} rx={12} fill="#1e293b" opacity={0.95} />
    <text x={960} y={1015} fill={ACTIVE} fontSize={25} fontWeight={600}
      textAnchor="middle" style={{fontFamily: FONT}}>
      {`Phase ${index + 1}/${total} — ${text}`}
    </text>
  </>
);

/** 데이터 셀 (버퍼 슬롯 / 페이지 / 그리드 칸) */
export const Cell: React.FC<{
  x: number; y: number; w: number; h: number;
  fill?: string; stroke?: string; opacity?: number; rx?: number;
}> = ({x, y, w, h, fill = 'none', stroke = EMPTY_STROKE, opacity = 1, rx = 4}) => (
  <rect x={x} y={y} width={w} height={h} rx={rx} fill={fill} stroke={stroke}
    strokeWidth={1.5} opacity={opacity} />
);

export const Label: React.FC<{
  x: number; y: number; size?: number; color?: string; weight?: number;
  anchor?: 'start' | 'middle' | 'end'; children: React.ReactNode;
}> = ({x, y, size = 22, color = '#94a3b8', weight = 400, anchor = 'start', children}) => (
  <text x={x} y={y} fill={color} fontSize={size} fontWeight={weight}
    textAnchor={anchor} style={{fontFamily: FONT}}>{children}</text>
);
