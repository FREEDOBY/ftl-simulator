# 05. 불량 블록 관리 — Use Case Diagram

액터: **FIL**(실패 상태 보고의 발원 — 이 그룹의 주 액터), **HIL**(spare 잔량 조회)

```mermaid
flowchart LR
  HIL(("HIL"))
  FIL(("FIL/NAND"))
  subgraph FTL["FTL — 불량 블록 관리"]
    UC51(["FR-5.1 initial bad block 스캔·등록"])
    UC52(["FR-5.2 grown bad block 격리·데이터 rebuild"])
    UC53(["FR-5.3 bad block 목록 영속화"])
  end
  FIL -->|"최초 초기화 시 마킹 패턴"| UC51
  FIL -->|"program·erase fail status"| UC52
  UC52 -->|"valid 데이터 재기록"| FIL
  UC51 -.->|"include"| UC53
  UC52 -.->|"include"| UC53
  UC53 -->|"메타 program"| FIL
  UC53 -->|"spare 잔량 SMART 반영"| HIL
```

노트: 이 그룹의 유스케이스는 전부 FIL의 상태 보고로 시작된다. HIL은 결과(spare 잔량, EOL)를 조회하는 수신자 역할.
