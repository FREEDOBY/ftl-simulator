# 05. 불량 블록 관리 (Bad Block Management)

출하 시 불량(initial bad block)과 런타임 발생 불량(grown bad block)을 격리하고 예비 블록으로 대체하는 기능.

---

## FR-5.1 Initial Bad Block 인식

**요구사항**: 최초 초기화 시 NAND 벤더가 마킹한 initial bad block을 스캔하여 bad block 목록에 등록하고, 사용 가능 블록 풀에서 영구 배제해야 한다.

**근거**: NAND는 출하 시부터 일정 비율의 불량 블록을 포함하며(벤더 스펙에 최대 비율 명시), 사용 시 데이터 유실 위험.

**검증 기준**:
- 벤더 마킹 패턴이 있는 블록이 할당 풀에 포함되지 않는다.
- initial bad block 스캔은 최초 1회만 수행되고 결과가 영속 보존된다 (마킹은 erase하면 지워지므로 재스캔 불가).

## FR-5.2 Grown Bad Block 처리

**요구사항**: 런타임에 program 실패 또는 erase 실패가 발생한 블록을 grown bad block으로 등록해야 한다. program 실패 시 해당 블록에 이미 기록된 valid 데이터는 다른 블록으로 재기록(rebuild)하고 매핑을 갱신해야 하며, 실패한 program 데이터는 쓰기 버퍼에서 재시도되어야 한다.

**근거**: 블록은 P/E 누적으로 수명 중 불량화된다. 실패 시점의 in-flight 데이터와 기존 데이터 모두 지켜야 한다.

**검증 기준**:
- program 실패 주입 테스트에서 해당 쓰기 데이터가 유실 없이 다른 블록에 기록된다.
- 실패 블록 내 기존 valid 데이터가 전부 이동되고 읽기 검증을 통과한다.
- erase 실패 주입 시 블록이 즉시 격리되고 free pool에 재진입하지 않는다.

## FR-5.3 Bad Block 목록 영속화

**요구사항**: bad block 목록(initial + grown)은 메타데이터로 영속화되어 전원 차단 후에도 유지되어야 한다. grown bad block 등록과 영속화 사이에 SPO가 발생해도 복구 과정에서 재감지 가능해야 한다.

**근거**: 목록 유실 시 불량 블록을 재사용하게 되어 반복적 데이터 유실 발생.

**검증 기준**:
- bad block 등록 직후 SPO → 재부팅 후 해당 블록이 사용 풀에 없다.
- SMART의 spare 블록 잔량 보고가 실제 목록과 일치한다.

## 설계 노트

- 예비(spare) 블록 풀 고갈 시점 = 디바이스 수명 종료(EOL) 조건 중 하나. 잔량 임계치에서 read-only 모드 전환 정책 필요 (07번 SMART 연계).
- grown bad block 판정은 1회 실패 즉시 vs 재시도 후 판정 — NAND 벤더 가이드라인을 따르되 과잉 판정으로 spare를 낭비하지 않도록 한다.
- 다이 단위 대규모 장애(die failure)는 본 그룹 범위 밖 — RAID-like 패리티(08번 FR-8.3 복구 경로)에서 다룬다.
