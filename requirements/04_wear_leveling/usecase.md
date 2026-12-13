# 04. 웨어 레벨링 — Use Case Diagram

액터: **내부 트리거**(P/E 편차 임계치), **FIL**(erase 이벤트 발생원·이동 수행)

```mermaid
flowchart LR
  TRG(("내부 트리거<br/>P/E 편차"))
  FIL(("FIL/NAND"))
  subgraph FTL["FTL — 웨어 레벨링"]
    UC41(["FR-4.1 블록별 P/E count 추적"])
    UC42(["FR-4.2 dynamic WL — 저마모 블록 우선 할당"])
    UC43(["FR-4.3 static WL — cold 데이터 강제 이동"])
  end
  FIL -->|"erase 완료 이벤트"| UC41
  UC42 -.->|"P/E 데이터 참조"| UC41
  TRG -->|"편차 임계치 초과"| UC43
  UC43 -.->|"P/E 데이터 참조"| UC41
  UC43 -->|"cold 데이터 이동 read·program"| FIL
```

노트: FR-4.2는 독립 유스케이스라기보다 블록 할당 시점마다 자동 적용되는 정책이다. HIL은 이 그룹에 직접 등장하지 않는다 — 쓰기량이라는 간접 원인만 제공.
