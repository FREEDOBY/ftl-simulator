import type {VideoDef} from '../arch/types';
import {flowVideo} from '../arch/ArchVideo';
import {staticArchVideo} from './architecture/video';
import {jobSchedulerFrameworkVideo} from './job-scheduler-framework/Video';
import {hostWriteFlow} from './host-write/flow';
import {gcFlow} from './gc/flow';
import {spoRecoveryFlow} from './spo-recovery/flow';
import {readErrorFlow} from './read-error/flow';
import {slcFoldFlow} from './slc-fold/flow';
import {writeAggregateVideo} from './write-aggregate/Video';
import {mapWriteScenariosVideo} from './map-write-scenarios/Video';
import {superblockAssemblyVideo} from './superblock-assembly/Video';
import {blockReplaceVideo} from './block-replace/Video';
import {metaUpdateVideo} from './meta-update/Video';
import {gcMapFlowVideo} from './gc-map-flow/Video';
import {mediaFailVideo} from './media-fail/Video';

/**
 * 비디오 레지스트리 — 비디오 1개 = 폴더 1개.
 * 정적뷰·동적뷰 모두 arch/layout.ts의 고정 배치를 공유한다:
 * 모든 모듈이 항상 표시되고, 동적뷰는 유스케이스 참여 모듈만 활성화.
 *
 * 새 동적뷰 추가: videos/<이름>/flow.ts 작성(steps만, 모듈 id는 layout.ts 기준)
 * 후 아래에 flowVideo(...) 한 줄 append.
 */
export const videos: VideoDef[] = [
  staticArchVideo,
  jobSchedulerFrameworkVideo,
  flowVideo(hostWriteFlow),
  flowVideo(gcFlow),
  flowVideo(spoRecoveryFlow),
  flowVideo(readErrorFlow),
  flowVideo(slcFoldFlow),
  // 쓰기/맵 과정 영상 (데이터 패널 + 미니 아키텍처)
  writeAggregateVideo,
  superblockAssemblyVideo,
  blockReplaceVideo,
  mapWriteScenariosVideo,
  metaUpdateVideo,
  gcMapFlowVideo,
  mediaFailVideo,
];
