import type React from 'react';

/** 레지스트리 항목 — 비디오 1개 (컴포넌트 종류 무관) */
export type VideoDef = {
  id: string;
  durationInFrames: number;
  component: React.ComponentType<any>;
  defaultProps: Record<string, unknown>;
};

/** 고정 배치의 모듈 1개 (모든 영상이 공유) */
export type ArchModule = {
  id: string;
  label: string;
  sub?: string;
  x: number;
  y: number;
  /** 등장 순서 그룹 (정적뷰 스태거), 0=HostMock … 6=NandMock */
  row: number;
  color: string;
  /** 박스 폭 오버라이드 (기본 NODE_W) */
  w?: number;
};

export type FlowStep = {
  from: string;
  to: string;
  label?: string;
  note?: string;
};

/** 동적뷰 스펙 — 노드는 공유 레이아웃을 쓰므로 steps만 정의 */
export type FlowSpec = {
  id: string;
  title: string;
  subtitle?: string;
  steps: FlowStep[];
};
