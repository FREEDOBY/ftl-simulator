# 08. 데이터 신뢰성 유지 — Read Reclaim (Reliability Maintenance)

읽기 마모(read disturb)와 시간 마모(data retention)로부터 데이터를 지키기 위해, 열화된 블록을 **더 망가지기 전에 다른 블록으로 재기록(reclaim/refresh)** 하는 기능. FR-8.1/8.2가 예방(proactive), FR-8.3이 치료(reactive)에 해당한다.

조직에 따라 refresh, block refresh, BGMS handling 등으로도 불린다.

---

## FR-8.1 Read Count 기반 Reclaim (Read Disturb 방어)

**요구사항**: 블록(또는 superblock) 단위 read count를 추적하고, 임계치 초과 시 해당 블록의 valid 데이터를 새 블록으로 이동한 뒤 원본 블록을 erase·회수해야 한다. erase 시 read count는 리셋한다.

**근거**: 읽기 시 인가되는 pass voltage가 이웃 셀을 약하게 program시켜, 반복 읽기만으로 비트가 뒤집힌다. 특히 read-hot 데이터(부트 영역, DB 인덱스)에서 심각.

**검증 기준**:
- 특정 블록 집중 읽기 워크로드에서 임계치 도달 시 reclaim이 발동하고, 이후 해당 데이터의 RBER이 리셋된다.
- 임계치는 "임계치 도달 시점의 RBER + 추가 마진"이 ECC 정정 한계 안쪽임을 특성 평가로 입증한다.

## FR-8.2 RBER 기반 Reclaim (Retention 포함 실측 방어)

**요구사항**: 호스트 읽기 및 주기적 patrol read(background media scan)에서 ECC 정정 비트 수(RBER)가 임계치를 초과한 블록을 reclaim 큐에 등록하고 재기록해야 한다. patrol read는 전체 valid 블록을 설계된 주기 내에 1회 이상 순회해야 한다.

**근거**: retention 열화는 read count로 감지할 수 없다(안 읽는 cold 데이터가 조용히 썩는다). 실제 에러율을 보는 것이 read disturb·retention·마모를 모두 포괄하는 2차 방어선.

**검증 기준**:
- 가속 retention 시험(고온 베이크) 후 patrol read가 열화 블록을 전수 검출하고 reclaim한다.
- patrol read 순회 주기가 최악 워크로드(호스트 I/O 포화)에서도 보장된다.
- patrol read + reclaim의 호스트 latency 영향이 QoS 한도 내이다 (스로틀링).

## FR-8.3 읽기 실패 복구 경로 (Read Retry Escalation)

**요구사항**: 기본 읽기의 ECC 정정 실패 시 다음 순서로 에스컬레이션해야 한다: (1) read retry (read voltage 보정 테이블 순차 적용) → (2) soft-decision decoding(LDPC soft decoding) → (3) 다이 간 RAID-like 패리티 복구(구성된 경우). 어느 단계에서든 복구에 성공한 데이터는 즉시 건강한 블록으로 이동(reclaim)하고, 최종 실패 시 UECC로 호스트에 보고해야 한다 (silent corruption 불허).

**근거**: reclaim이 늦었거나 급격한 열화 시의 최후 방어선. 복구된 데이터를 제자리에 두면 다음 읽기에서 또 실패한다.

**검증 기준**:
- 에러 주입 레벨별로 각 단계가 설계된 순서로 동작한다 (단계별 성공률 로깅).
- 복구 성공 데이터가 reclaim되어 재읽기 시 기본 읽기로 성공한다.
- 복구 불가 시 잘못된 데이터 반환 0건, UECC 상태 반환 100%.

## FR-8.4 메타데이터 자체 보호

**요구사항**: 매핑 테이블·체크포인트·journal 등 FTL 메타데이터 저장 영역도 FR-8.1~8.3과 동등 이상의 보호(이중화 기록, CRC, 전용 reclaim)를 받아야 한다.

**근거**: 사용자 데이터 1페이지 손실은 UECC 1건이지만, 매핑 테이블 손실은 드라이브 전체 접근 불능이다.

**검증 기준**:
- 메타데이터 블록에 대한 read disturb/retention 시험에서 복구 가능성이 유지된다.
- 메타데이터 사본 1개 손상 시 나머지 사본으로 부팅 성공.

## 설계 노트

- reclaim 이동 엔진은 GC(03)·static WL(04)과 공유 — 트리거(공간/마모/신뢰성)만 다른 동일 인프라.
- reclaim도 WAF에 기여하므로 임계치 과민 설정 주의: read-heavy 워크로드에서 쓰기 없이 NAND가 닳는 역설 방지.
- read count는 블록별 정밀 유지 vs superblock 집계/확률적 카운팅 — 메모리 예산과 타협.
- read-hot 데이터는 reclaim 시 SLC 영역(09)으로 옮기는 최적화 고려 (SLC는 read disturb 내성이 높음).
