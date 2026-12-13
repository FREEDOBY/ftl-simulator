# 06. 메타데이터 영속화 / SPO 복구 — Use Case Diagram

액터: **내부 트리거**(체크포인트 주기·쓰기량), **전원 이벤트**(SPO·부팅 — 이 그룹 고유의 액터), **FIL**(메타 저장·스캔 대상)

```mermaid
flowchart LR
  TRG(("내부 트리거<br/>주기·쓰기량"))
  PWR(("전원 이벤트<br/>SPO·부팅"))
  FIL(("FIL/NAND"))
  subgraph FTL["FTL — 메타 영속화·복구"]
    UC61(["FR-6.1 메타데이터 체크포인트"])
    UC62(["FR-6.2 journal·P2L 변경분 기록"])
    UC63(["FR-6.3 SPO 복구 — 체크포인트 로드 후 replay"])
    UC64(["FR-6.4 쓰다 만 페이지 감지·무효화"])
    UC65(["FR-6.5 복구 시간 TTR 한도 준수"])
  end
  TRG -->|"주기 도래"| UC61
  UC61 -->|"메타 program"| FIL
  UC62 -->|"OOB·journal program"| FIL
  PWR -->|"부팅"| UC63
  UC63 -.->|"include"| UC64
  UC63 -.->|"constraint"| UC65
  UC63 -->|"체크포인트 read, 오픈 블록 scan"| FIL
```

노트: FR-6.2는 모든 쓰기 유스케이스(02, 03, 08, 09의 이동 포함)에 include되는 공통 유스케이스다. 검증 시 전원 이벤트 액터는 NandMock의 PowerCut이 연기한다.
