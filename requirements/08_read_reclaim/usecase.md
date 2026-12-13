# 08. 데이터 신뢰성 유지 — Read Reclaim — Use Case Diagram

액터: **HIL**(읽기 발원 — read count 누적·에러 발견의 계기), **내부 트리거**(patrol 주기), **FIL**(ecc_result 보고·이동 수행)

```mermaid
flowchart LR
  HIL(("HIL"))
  TRG(("내부 트리거<br/>patrol 주기"))
  FIL(("FIL/NAND"))
  subgraph FTL["FTL — Read Reclaim"]
    UC81(["FR-8.1 read count 임계치 기반 reclaim"])
    UC82(["FR-8.2 RBER·patrol 기반 reclaim"])
    UC83(["FR-8.3 읽기 실패 에스컬레이션 복구"])
    UC84(["FR-8.4 메타데이터 자체 보호"])
  end
  HIL -->|"read 반복"| UC81
  TRG -->|"patrol 순회"| UC82
  FIL -->|"정정 비트 수 보고"| UC82
  FIL -->|"UECC 보고"| UC83
  UC83 -->|"retry read, soft decoding"| FIL
  UC83 -.->|"복구 성공 시 reclaim 등록"| UC82
  UC81 -->|"valid 재기록·erase"| FIL
  UC82 -->|"valid 재기록·erase"| FIL
  UC84 -.->|"메타 영역에 동일 보호 적용"| UC82
```

노트: 8.1/8.2는 예방, 8.3은 치료 경로. HIL은 읽기로 열화를 유발·발견하는 간접 액터이고, 판단 입력(ecc_result)은 전부 FIL이 제공한다.
