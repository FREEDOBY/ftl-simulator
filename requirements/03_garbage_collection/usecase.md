# 03. 가비지 컬렉션 — Use Case Diagram

액터: **내부 트리거**(free block 수위·idle 감지 — GC의 실제 발원), **HIL**(경합 상대), **FIL**(이동 수행)

```mermaid
flowchart LR
  TRG(("내부 트리거<br/>수위·idle"))
  HIL(("HIL"))
  FIL(("FIL/NAND"))
  subgraph FTL["FTL — 가비지 컬렉션"]
    UC31(["FR-3.1 free 수위 기반 GC 기동"])
    UC32(["FR-3.2 victim 블록 선정"])
    UC33(["FR-3.3 이동 중 호스트 쓰기 race 처리"])
    UC34(["FR-3.4 host I/O 대비 스로틀링"])
    UC35(["FR-3.5 background GC"])
  end
  TRG -->|"free 부족"| UC31
  TRG -->|"idle 감지"| UC35
  UC31 -.->|"include"| UC32
  UC32 -.->|"include"| UC33
  HIL -->|"동일 LBA write 경합"| UC33
  HIL -->|"I/O 부하"| UC34
  UC34 -->|"이동 read·program·erase 페이싱"| FIL
  UC33 -->|"valid 이동"| FIL
```

노트: GC는 HIL이 시작하는 유스케이스가 아니다. HIL은 race(FR-3.3)와 스로틀링(FR-3.4)에서 **경합 액터**로만 등장한다.
