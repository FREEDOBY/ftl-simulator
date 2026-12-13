# 09. SLC 캐시 관리 — Use Case Diagram

액터: **HIL**(쓰기 버스트 발원), **내부 트리거**(idle·캐시 수위), **FIL**(SLC/TLC 모드 program)

```mermaid
flowchart LR
  HIL(("HIL"))
  TRG(("내부 트리거<br/>idle·캐시 수위"))
  FIL(("FIL/NAND"))
  subgraph FTL["FTL — SLC 캐시"]
    UC91(["FR-9.1 동적 SLC 캐시 운용·TLC fallback"])
    UC92(["FR-9.2 SLC→TLC fold"])
  end
  HIL -->|"write 버스트"| UC91
  UC91 -->|"SLC mode program"| FIL
  UC91 -->|"캐시 소진 시 TLC 직쓰기"| FIL
  TRG -->|"idle 감지, 캐시 회수 필요"| UC92
  UC92 -->|"SLC read 후 TLC program"| FIL
  UC92 -.->|"이동분 매핑 갱신은 01 그룹에 위임"| UC91
```

노트: FR-9.1은 HIL 발원(전경), FR-9.2는 내부 트리거 발원(배경)으로 발원이 다르다. fold 실행은 공용 이동 엔진(DataRelocator) 경유.
