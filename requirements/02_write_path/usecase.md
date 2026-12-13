# 02. 쓰기 경로 / 데이터 배치 — Use Case Diagram

액터: **HIL**(write/flush 발원), **FIL**(program 수행)

```mermaid
flowchart LR
  HIL(("HIL"))
  FIL(("FIL/NAND"))
  subgraph FTL["FTL — 쓰기 경로"]
    UC21(["FR-2.1 페이지 단위 집계·partial write 병합"])
    UC22(["FR-2.2 채널·다이 스트라이핑 배치"])
    UC23(["FR-2.3 host·GC 쓰기 스트림 분리"])
    UC24(["FR-2.4 Flush·FUA 영속화 보장"])
  end
  HIL -->|"write"| UC21
  HIL -->|"flush, FUA"| UC24
  UC21 -.->|"include"| UC22
  UC22 -.->|"include"| UC23
  UC22 -->|"병렬 program"| FIL
  UC24 -->|"버퍼 잔량 program"| FIL
```

노트: FR-2.3의 "GC 스트림" 쪽 발원은 08·03 그룹의 내부 트리거다 — 이 다이어그램은 host 스트림 관점만 그린 것.
