# 07. 호스트 명령 지원 — Use Case Diagram

액터: **HIL**(이 그룹의 주 액터 — 모든 유스케이스의 발원), **FIL**(Sanitize 등 매체 동작 수행)

```mermaid
flowchart LR
  HIL(("HIL"))
  FIL(("FIL/NAND"))
  subgraph FTL["FTL — 호스트 명령 처리"]
    UC71(["FR-7.1 TRIM — 매핑 해제·invalid 처리"])
    UC72(["FR-7.2 Flush·Write Zeroes·Format·Sanitize"])
    UC73(["FR-7.3 멀티 네임스페이스 — 보류"])
    UC74(["FR-7.4 SMART·수명 보고, EOL 처리"])
  end
  HIL -->|"deallocate"| UC71
  HIL -->|"관리 명령"| UC72
  HIL -->|"상태 조회"| UC74
  UC72 -->|"전 블록 erase - Sanitize"| FIL
  UC74 -->|"수명·spare 보고"| HIL
  style UC73 stroke-dasharray: 5 5
```

노트: FR-7.3은 mock 단계 보류(점선). FR-7.1/7.2의 실제 작업은 01(매핑 해제)·06(메타 초기화) 그룹 유스케이스에 위임된다.
