# FTL Flow Videos (Remotion)

`design/module_architecture.md`의 유스케이스별 모듈 흐름을 애니메이션으로 그리는 Remotion 프로젝트.

## 실행

```powershell
cd tools\remotion
npm start          # Remotion Studio (브라우저 미리보기) 실행
```

## 렌더링 (mp4 출력)

```powershell
npx remotion render HostWriteFlow out\host-write.mp4
npx remotion render GcFlow out\gc.mp4
```

## 핵심 규칙: 고정 배치 + 유스케이스별 활성화

정적뷰·동적뷰 모두 `src/arch/layout.ts`의 **고정 모듈 배치를 공유**한다.
모든 모듈이 항상 화면에 깔리고, 동적뷰는 해당 유스케이스 참여 모듈·경로만 활성화(비참여는 흐림).
좌표/모듈 변경은 layout.ts 한 곳만 고치면 전 영상에 반영된다.

```
src\
├── arch\                      # 공유 레이어
│   ├── layout.ts              # ★ 고정 모듈 배치 (전 영상 공통)
│   ├── ArchVideo.tsx          # 정적뷰·동적뷰 렌더 엔진, flowVideo()
│   └── types.ts
├── videos\                    # 비디오 1개 = 폴더 1개
│   ├── index.ts               # 레지스트리 — 여기에 append
│   ├── architecture\video.ts  # 정적뷰
│   ├── host-write\flow.ts     # 동적뷰들
│   ├── gc\flow.ts
│   ├── spo-recovery\flow.ts
│   ├── read-error\flow.ts
│   └── slc-fold\flow.ts
└── Root.tsx                   # 레지스트리 순회 자동 등록 (수정할 일 없음)
```

## 새 동적뷰 추가하는 법

1. `src/videos/<비디오명>/flow.ts` 작성 (기존 폴더 복사 추천). `steps`만 정의하면 된다 —
   `from`/`to`는 layout.ts의 모듈 id(모듈명 그대로), `label`(화살표 텍스트), `note`(하단 캡션)
2. `src/videos/index.ts` 배열에 `flowVideo(...)` 한 줄 append — 끝. (Root.tsx 수정 불필요)

전체 일괄 렌더: `.\render-all.ps1` → 등록된 모든 비디오가 `out\<id>.mp4`로 렌더링된다.

### 좌표 가이드

- 캔버스 1920x1080, 타이틀 영역 y<140, 캡션 영역 y>960 → 노드는 **y 200~900** 사이에 배치
- 노드 박스 크기 180x80 — 겹치지 않게 x 간격 300 이상 권장
- 화살표는 직선이므로 두 노드 사이에 다른 노드가 끼지 않도록 배치

### 레이어 색상 컨벤션

| 계층 | 색 | 모듈 |
|------|-----|------|
| 진입 | `#38bdf8` | RequestDispatcher, HealthMonitor |
| FTL 전경 | `#a78bfa` | AddressTranslator, WriteAggregator, PageAllocator, SlcCacheManager |
| FTL 배경 | `#fb923c` | GarbageCollector, WearLeveler, ReadReclaimer, DataRelocator, JobScheduler |
| 자원 관리 | `#f472b6` | BlockAllocator, BadBlockHandler, ReadErrorHandler |
| 메타 | `#e879f9` | MetaRecovery |
| Mock | `#34d399` | NandMock (HostMock은 노드로 표시하지 않음) |

## 포함된 샘플

- `HostWriteFlow` — 호스트 쓰기 정상 경로 (FR-1/2/6)
- `GcFlow` — GC 1회전: 트리거 → victim 선정 → JSC 중재 → BKM 이동 → race 방어 CAS 갱신 (FR-3)

추후 후보: ReadFailFlow (ERH 에스컬레이션, FR-8.3), SpoRecoveryFlow (MTM 부팅 복구, FR-6), SlcFoldFlow (FR-9.2)
