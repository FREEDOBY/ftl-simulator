# 01. 주소 변환 — Use Case Diagram

액터: **HIL**(read/write/trim 요청 발원), **FIL**(NAND 접근 서비스)

```mermaid
flowchart LR
  HIL(("HIL"))
  FIL(("FIL/NAND"))
  subgraph FTL["FTL — 주소 변환"]
    UC11(["FR-1.1 LBA→PBA 변환 조회"])
    UC12(["FR-1.2 out-of-place 쓰기 매핑 원자 갱신"])
    UC13(["FR-1.3 unmapped LBA에 zero 응답"])
    UC14(["FR-1.4 매핑 세그먼트 demand load / flush"])
  end
  HIL -->|"read"| UC11
  HIL -->|"write"| UC12
  HIL -->|"unmapped read"| UC13
  UC11 -.->|"캐시 미스 시 include"| UC14
  UC14 -->|"세그먼트 read/program"| FIL
  UC12 -->|"신규 페이지 program 완료 후"| FIL
```

노트: FR-1.3은 FIL 접근 없이 FTL 내부에서 종결된다 (zero 패턴 반환). FR-1.4는 DRAM 제약 구성에서만 활성.
